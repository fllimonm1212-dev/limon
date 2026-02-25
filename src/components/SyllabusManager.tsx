import React, { useState, useEffect, useMemo } from 'react';
import { UploadCloud, FileText, Loader2, BookOpen, Trash2, Layers, CheckCircle, Circle, BarChart2, Calendar } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { GoogleGenAI, Type } from '@google/genai';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from 'recharts';

pdfjsLib.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;

interface Topic {
  id: string;
  name: string;
  completed: boolean;
  completedAt?: number;
}

interface CourseSyllabus {
  id: string;
  courseCode: string;
  courseTitle: string;
  credits?: string;
  description?: string;
  modules: {
    title: string;
    topics: Topic[];
  }[];
}

const SyllabusManager = () => {
  const [courses, setCourses] = useState<CourseSyllabus[]>(() => {
    const saved = localStorage.getItem('study_syllabus');
    if (!saved) return [];
    try {
      const parsed = JSON.parse(saved);
      // Migrate old data if topics are strings
      return parsed.map((course: any) => ({
        ...course,
        modules: course.modules.map((m: any) => ({
          ...m,
          topics: m.topics.map((t: any) => 
            typeof t === 'string' 
              ? { id: crypto.randomUUID(), name: t, completed: false } 
              : t
          )
        }))
      }));
    } catch (e) {
      return [];
    }
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'courses' | 'reports'>('courses');
  const [selectedFilterCourseId, setSelectedFilterCourseId] = useState<string>('all');

  useEffect(() => {
    localStorage.setItem('study_syllabus', JSON.stringify(courses));
  }, [courses]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFile = e.target.files?.[0];
    if (!uploadedFile) return;

    setLoading(true);
    setError(null);

    try {
      let filePart: any = null;
      let fullText = '';

      if (uploadedFile.type === 'application/pdf') {
        const arrayBuffer = await uploadedFile.arrayBuffer();
        let binary = '';
        const bytes = new Uint8Array(arrayBuffer);
        const len = bytes.byteLength;
        for (let i = 0; i < len; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        const base64 = window.btoa(binary);
        
        filePart = {
          inlineData: {
            data: base64,
            mimeType: 'application/pdf'
          }
        };
      } else if (uploadedFile.type === 'text/plain') {
        fullText = await uploadedFile.text();
        if (!fullText.trim()) {
          throw new Error('Could not extract text from the file.');
        }
      } else {
        throw new Error('Unsupported file type. Please upload a PDF or TXT file.');
      }

      // Call Gemini API
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      
      const parts: any[] = [];
      if (filePart) {
        parts.push(filePart);
      }
      
      parts.push({
        text: `Extract the syllabus information from the provided document.
Identify each distinct course. For each course, extract the course code, course title, credits (if available), a brief description (if available), and the modules/topics covered.
Return the data as a JSON array of objects.
${fullText ? `\nText:\n${fullText.substring(0, 30000)}` : ''}`
      });

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                courseCode: { type: Type.STRING, description: "e.g., CSE101, PHY101" },
                courseTitle: { type: Type.STRING, description: "e.g., Introduction to Computer Science" },
                credits: { type: Type.STRING, description: "e.g., 3.0" },
                description: { type: Type.STRING },
                modules: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING, description: "e.g., Module 1: Basics, or Unit 1" },
                      topics: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING }
                      }
                    },
                    required: ["title", "topics"]
                  }
                }
              },
              required: ["courseCode", "courseTitle", "modules"]
            }
          }
        }
      });

      const jsonStr = response.text?.trim() || '[]';
      const parsedCourses = JSON.parse(jsonStr);

      const newCourses: CourseSyllabus[] = parsedCourses.map((c: any) => ({
        ...c,
        id: crypto.randomUUID(),
        modules: c.modules.map((m: any) => ({
          ...m,
          topics: m.topics.map((t: string) => ({
            id: crypto.randomUUID(),
            name: t,
            completed: false
          }))
        }))
      }));

      setCourses(prev => [...prev, ...newCourses]);

    } catch (err: any) {
      console.error('Error parsing syllabus:', err);
      setError(err.message || 'Failed to parse syllabus. Please try again.');
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  };

  const removeCourse = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setCourses(prev => prev.filter(c => c.id !== id));
  };

  const toggleTopic = (courseId: string, moduleIdx: number, topicId: string) => {
    setCourses(prev => prev.map(course => {
      if (course.id !== courseId) return course;
      const newModules = [...course.modules];
      const module = { ...newModules[moduleIdx] };
      const newTopics = module.topics.map(t => {
        if (t.id === topicId) {
          return {
            ...t,
            completed: !t.completed,
            completedAt: !t.completed ? Date.now() : undefined
          };
        }
        return t;
      });
      module.topics = newTopics;
      newModules[moduleIdx] = module;
      return { ...course, modules: newModules };
    }));
  };

  // Progress calculations
  const { totalTopics, completedTopics, overallProgress, courseProgress } = useMemo(() => {
    let total = 0;
    let completed = 0;
    const courseProg: Record<string, { total: number, completed: number, percent: number }> = {};

    courses.forEach(course => {
      let cTotal = 0;
      let cCompleted = 0;
      course.modules.forEach(m => {
        m.topics.forEach(t => {
          total++;
          cTotal++;
          if (t.completed) {
            completed++;
            cCompleted++;
          }
        });
      });
      courseProg[course.id] = {
        total: cTotal,
        completed: cCompleted,
        percent: cTotal > 0 ? Math.round((cCompleted / cTotal) * 100) : 0
      };
    });

    return {
      totalTopics: total,
      completedTopics: completed,
      overallProgress: total > 0 ? Math.round((completed / total) * 100) : 0,
      courseProgress: courseProg
    };
  }, [courses]);

  // Chart data calculations
  const chartData = useMemo(() => {
    const last7Days = Array.from({ length: 7 }).map((_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      return {
        date: d.toLocaleDateString('en-US', { weekday: 'short' }),
        timestamp: d.setHours(0, 0, 0, 0),
        completed: 0
      };
    });

    courses.forEach(course => {
      course.modules.forEach(m => {
        m.topics.forEach(t => {
          if (t.completed && t.completedAt) {
            const tDate = new Date(t.completedAt).setHours(0, 0, 0, 0);
            const day = last7Days.find(d => d.timestamp === tDate);
            if (day) {
              day.completed++;
            }
          }
        });
      });
    });

    return last7Days;
  }, [courses]);

  const monthlyChartData = useMemo(() => {
    const last12Months = Array.from({ length: 12 }).map((_, i) => {
      const d = new Date();
      d.setMonth(d.getMonth() - (11 - i));
      return {
        month: d.toLocaleDateString('en-US', { month: 'short' }),
        year: d.getFullYear(),
        monthIndex: d.getMonth(),
        completed: 0
      };
    });

    courses.forEach(course => {
      course.modules.forEach(m => {
        m.topics.forEach(t => {
          if (t.completed && t.completedAt) {
            const tDate = new Date(t.completedAt);
            const month = last12Months.find(d => d.monthIndex === tDate.getMonth() && d.year === tDate.getFullYear());
            if (month) {
              month.completed++;
            }
          }
        });
      });
    });

    return last12Months;
  }, [courses]);

  const filteredCourses = useMemo(() => {
    if (selectedFilterCourseId === 'all') return courses;
    return courses.filter(c => c.id === selectedFilterCourseId);
  }, [courses, selectedFilterCourseId]);

  return (
    <div className="h-full flex flex-col animate-in fade-in duration-300">
      <header className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Syllabus Progress</h1>
          <p className="text-slate-500 text-sm mt-1">Track your course syllabus and monitor your study progress.</p>
        </div>
        <div className="flex space-x-2 bg-slate-100 p-1 rounded-xl">
          <button
            onClick={() => setActiveTab('courses')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${activeTab === 'courses' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
          >
            <BookOpen size={16} className="inline mr-2" />
            Courses
          </button>
          <button
            onClick={() => setActiveTab('reports')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${activeTab === 'reports' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
          >
            <BarChart2 size={16} className="inline mr-2" />
            Reports
          </button>
        </div>
      </header>

      {activeTab === 'courses' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1 min-h-0">
          {/* Upload Section */}
          <div className="lg:col-span-1 space-y-6 overflow-y-auto pr-2">
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
              <h2 className="text-lg font-semibold text-slate-800 mb-4">Upload Syllabus</h2>
              <label className="flex flex-col items-center justify-center w-full h-40 border-2 border-slate-300 border-dashed rounded-xl cursor-pointer bg-slate-50 hover:bg-slate-100 transition-colors relative overflow-hidden">
                {loading ? (
                  <div className="flex flex-col items-center justify-center text-indigo-600">
                    <Loader2 className="w-8 h-8 mb-2 animate-spin" />
                    <p className="text-sm font-medium">Extracting Courses...</p>
                    <p className="text-xs text-indigo-400 mt-1 text-center px-4">This might take a few moments.</p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center pt-5 pb-6">
                    <UploadCloud className="w-10 h-10 text-slate-400 mb-3" />
                    <p className="text-sm text-slate-600 font-medium">Click to upload PDF</p>
                    <p className="text-xs text-slate-500 mt-1">AI will automatically extract courses</p>
                  </div>
                )}
                <input 
                  type="file" 
                  className="hidden" 
                  accept=".pdf,.txt" 
                  onChange={handleFileUpload} 
                  disabled={loading}
                />
              </label>
              
              {error && (
                <div className="mt-4 p-3 bg-red-50 text-red-700 text-sm rounded-lg border border-red-100">
                  {error}
                </div>
              )}
            </div>

            {/* Overall Progress */}
            {courses.length > 0 && (
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                <h3 className="font-semibold text-slate-800 mb-4 flex items-center">
                  <BarChart2 size={18} className="mr-2 text-indigo-600" />
                  Overall Progress
                </h3>
                <div className="flex items-end justify-between mb-2">
                  <span className="text-3xl font-bold text-slate-900">{overallProgress}%</span>
                  <span className="text-sm text-slate-500 mb-1">{completedTopics} of {totalTopics} topics</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-3 mb-2 overflow-hidden">
                  <div 
                    className="bg-indigo-600 h-3 rounded-full transition-all duration-500 ease-out" 
                    style={{ width: `${overallProgress}%` }}
                  ></div>
                </div>
              </div>
            )}
          </div>

          {/* Courses Display Section */}
          <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden flex flex-col">
            <div className="p-4 border-b border-slate-100 bg-slate-50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <h2 className="font-semibold text-slate-800 flex items-center">
                <Layers className="mr-2 text-indigo-600" size={20} />
                Your Courses ({courses.length})
              </h2>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                {courses.length > 0 && (
                  <select
                    value={selectedFilterCourseId}
                    onChange={(e) => setSelectedFilterCourseId(e.target.value)}
                    className="bg-white border border-slate-200 text-slate-700 text-sm rounded-lg focus:ring-indigo-500 focus:border-indigo-500 block w-full sm:w-auto p-2"
                  >
                    <option value="all">All Courses</option>
                    {courses.map(c => (
                      <option key={c.id} value={c.id}>{c.courseCode}</option>
                    ))}
                  </select>
                )}
                {courses.length > 0 && (
                  <button 
                    onClick={() => setCourses([])}
                    className="text-xs text-red-600 hover:text-red-700 font-medium px-3 py-2 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    Clear All
                  </button>
                )}
              </div>
            </div>
            
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-50/50">
              {courses.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-400 text-center">
                  <BookOpen size={48} className="mb-4 opacity-20" />
                  <p className="text-lg font-medium text-slate-600 mb-1">No courses added yet</p>
                  <p className="text-sm max-w-sm">Upload a syllabus PDF on the left to automatically extract your courses and topics.</p>
                </div>
              ) : (
                <div className="space-y-8 pb-10">
                  {filteredCourses.map((course) => (
                    <div key={course.id} className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm flex flex-col">
                      {/* Course Header */}
                      <div className="p-5 sm:p-6 border-b border-slate-100 bg-white flex items-start justify-between">
                        <div className="flex-1 pr-4">
                          <div className="flex items-center flex-wrap gap-2 mb-2">
                            <span className="px-2.5 py-1 bg-indigo-100 text-indigo-800 text-xs font-bold rounded-md">
                              {course.courseCode}
                            </span>
                            {course.credits && (
                              <span className="px-2.5 py-1 bg-slate-100 text-slate-700 text-xs font-medium rounded-md">
                                {course.credits} Credits
                              </span>
                            )}
                          </div>
                          <h3 className="text-xl font-bold text-slate-900 leading-tight mb-3">{course.courseTitle}</h3>
                          
                          {/* Course Progress Bar */}
                          <div className="flex items-center space-x-3 max-w-md">
                            <div className="flex-1 bg-slate-100 rounded-full h-2 overflow-hidden">
                              <div 
                                className="bg-emerald-500 h-2 rounded-full transition-all duration-500" 
                                style={{ width: `${courseProgress[course.id]?.percent || 0}%` }}
                              ></div>
                            </div>
                            <span className="text-xs font-bold text-slate-600 w-10 text-right">
                              {courseProgress[course.id]?.percent || 0}%
                            </span>
                          </div>
                        </div>
                        <button 
                          onClick={(e) => removeCourse(course.id, e)}
                          className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors flex-shrink-0"
                          title="Remove course"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>

                      {/* Course Modules */}
                      <div className="p-5 sm:p-6 bg-slate-50/30">
                        {course.modules && course.modules.length > 0 ? (
                          <div className="space-y-6">
                            {course.modules.map((module, mIdx) => (
                              <div key={mIdx} className="relative pl-5 sm:pl-7 border-l-2 border-indigo-100">
                                <div className="absolute -left-[5px] top-1.5 w-2 h-2 rounded-full bg-indigo-500 shadow-sm"></div>
                                <h5 className="font-bold text-slate-800 mb-3 text-base">{module.title}</h5>
                                <ul className="space-y-2">
                                  {module.topics.map((topic) => (
                                    <li 
                                      key={topic.id} 
                                      className={`flex items-start p-3 rounded-lg border shadow-sm cursor-pointer transition-all ${
                                        topic.completed 
                                          ? 'bg-emerald-50 border-emerald-100' 
                                          : 'bg-white border-slate-100 hover:border-indigo-200'
                                      }`}
                                      onClick={() => toggleTopic(course.id, mIdx, topic.id)}
                                    >
                                      <button className="mr-3 mt-0.5 flex-shrink-0 text-indigo-500 focus:outline-none">
                                        {topic.completed ? (
                                          <CheckCircle size={18} className="text-emerald-500" />
                                        ) : (
                                          <Circle size={18} className="text-slate-300 hover:text-indigo-400" />
                                        )}
                                      </button>
                                      <span className={`leading-relaxed text-sm ${topic.completed ? 'text-emerald-800 line-through opacity-70' : 'text-slate-700'}`}>
                                        {topic.name}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="flex flex-col items-center justify-center py-10 text-slate-400">
                            <p className="text-sm italic">No modules extracted for this course.</p>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Reports View */
        <div className="flex-1 overflow-y-auto bg-slate-50/50 rounded-2xl border border-slate-100 p-4 sm:p-6">
          <div className="max-w-5xl mx-auto space-y-6">
            
            {/* Top Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                <h3 className="text-slate-500 text-sm font-medium mb-1">Total Progress</h3>
                <div className="flex items-end space-x-2">
                  <span className="text-4xl font-bold text-indigo-600">{overallProgress}%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2 mt-4 overflow-hidden">
                  <div className="bg-indigo-600 h-2 rounded-full" style={{ width: `${overallProgress}%` }}></div>
                </div>
              </div>
              
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                <h3 className="text-slate-500 text-sm font-medium mb-1">Topics Completed</h3>
                <div className="flex items-end space-x-2">
                  <span className="text-4xl font-bold text-emerald-600">{completedTopics}</span>
                  <span className="text-slate-400 mb-1">/ {totalTopics}</span>
                </div>
              </div>

              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                <h3 className="text-slate-500 text-sm font-medium mb-1">Courses Tracked</h3>
                <div className="flex items-end space-x-2">
                  <span className="text-4xl font-bold text-amber-500">{courses.length}</span>
                </div>
              </div>
            </div>

            {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Course Progress Chart */}
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                <h3 className="font-bold text-slate-800 mb-6 flex items-center">
                  <BarChart2 size={18} className="mr-2 text-indigo-500" />
                  Course Completion
                </h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={courses.map(c => ({ name: c.courseCode, percent: courseProgress[c.id]?.percent || 0 }))} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} domain={[0, 100]} />
                      <Tooltip 
                        cursor={{ fill: '#f8fafc' }}
                        contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                      />
                      <Bar dataKey="percent" fill="#6366f1" radius={[4, 4, 0, 0]} barSize={32} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Activity Chart */}
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                <h3 className="font-bold text-slate-800 mb-6 flex items-center">
                  <Calendar size={18} className="mr-2 text-emerald-500" />
                  Topics Completed (Last 7 Days)
                </h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} allowDecimals={false} />
                      <Tooltip 
                        contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                      />
                      <Line type="monotone" dataKey="completed" stroke="#10b981" strokeWidth={3} dot={{ r: 4, fill: '#10b981', strokeWidth: 2, stroke: '#fff' }} activeDot={{ r: 6 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Monthly Activity Chart */}
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 lg:col-span-2">
                <h3 className="font-bold text-slate-800 mb-6 flex items-center">
                  <Calendar size={18} className="mr-2 text-indigo-500" />
                  Topics Completed (Monthly)
                </h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlyChartData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} allowDecimals={false} />
                      <Tooltip 
                        cursor={{ fill: '#f8fafc' }}
                        contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                      />
                      <Bar dataKey="completed" fill="#8b5cf6" radius={[4, 4, 0, 0]} barSize={32} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

          </div>
        </div>
      )}
    </div>
  );
};

export default SyllabusManager;

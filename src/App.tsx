import React, { useState, useEffect, useRef } from 'react';
import { BookOpen, CheckSquare, Clock, MessageSquare, Plus, Trash2, Play, Pause, RotateCcw, Send, GraduationCap, LayoutDashboard, Menu, X, Folder, UploadCloud, File as FileIcon, Image as ImageIcon, FileText, Download, FolderPlus, ArrowLeft, Eye, Youtube, ExternalLink, FileSpreadsheet, Presentation, FileArchive, FileAudio, FileVideo, Paperclip, Calendar, Bell, BarChart2, Gamepad2, Trophy, Sigma, FileQuestion, Lightbulb, Save, Bookmark, Zap, Settings, Tag, PenTool } from 'lucide-react';
import { GoogleGenAI, Type } from '@google/genai';
import Markdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import html2canvas from 'html2canvas';
import * as pdfjsLib from 'pdfjs-dist';
import LudoGame from './components/LudoGame';
import HandwritingNotes from './components/HandwritingNotes';
import SyllabusManager from './components/SyllabusManager';
import TextToPdf from './components/TextToPdf';

// Configure pdfjs worker
pdfjsLib.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;

// --- Types ---
type Tab = 'dashboard' | 'tasks' | 'pomodoro' | 'ai-tutor' | 'files' | 'routine' | 'game' | 'formulas' | 'prev-questions' | 'suggestions' | 'handwriting' | 'syllabus' | 'text-to-pdf';
type Task = { id: string; text: string; completed: boolean; createdAt: number; dueDate: string; tag?: string };
type Message = { role: 'user' | 'model'; text: string; attachments?: { name: string; type: string; url: string }[] };
type StudyFile = { id: string; name: string; size: number; type: string; url: string; createdAt: number; isFolder?: boolean; parentId: string | null };
type UploadingFile = { id: string; name: string; size: number; type: string; progress: number; originalFile: File; targetFolderId: string | null };
type RoutineItem = { id: string; title: string; dayOfWeek: number; startTime: string; endTime: string; type: 'class' | 'study' | 'break' };
type Formula = { id: string; fileId: string; fileName: string; content: string; createdAt: number };
type PrevQuestion = { id: string; subject: string; year: string; fileName: string; fileUrl: string; type: string; createdAt: number; isFolder?: boolean; parentId?: string | null };
type SavedQuestion = { id: string; question: string; answer: string; year?: string; type: 'previous' | 'suggestion' };

// --- Components ---

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // File Manager State
  const [files, setFiles] = useState<StudyFile[]>(() => {
    const saved = localStorage.getItem('uni-files');
    return saved ? JSON.parse(saved) : [];
  });
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [isAddingLink, setIsAddingLink] = useState(false);
  const [newLinkName, setNewLinkName] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [viewingPdf, setViewingPdf] = useState<StudyFile | null>(null);
  const [uploadingFiles, setUploadingFiles] = useState<UploadingFile[]>([]);

  // Formulas State
  const [formulas, setFormulas] = useState<Formula[]>(() => {
    const saved = localStorage.getItem('uni-formulas');
    return saved ? JSON.parse(saved) : [];
  });
  const [isExtracting, setIsExtracting] = useState<Record<string, boolean>>({});

  // Previous Questions State
  const [prevQuestions, setPrevQuestions] = useState<PrevQuestion[]>(() => {
    const saved = localStorage.getItem('uni-prev-qs');
    return saved ? JSON.parse(saved) : [];
  });
  const [pqSubject, setPqSubject] = useState('');
  const [pqYear, setPqYear] = useState('');
  const pqFileRef = useRef<HTMLInputElement>(null);
  const [currentPqFolderId, setCurrentPqFolderId] = useState<string | null>(null);
  const [isCreatingPqFolder, setIsCreatingPqFolder] = useState(false);
  const [newPqFolderName, setNewPqFolderName] = useState('');
  const [isAnalyzingPqFolder, setIsAnalyzingPqFolder] = useState(false);
  const [pqFolderAnalysisResults, setPqFolderAnalysisResults] = useState<{previous: any[], suggestions: any[]} | null>(null);
  const pqAnalyzeCancelTokenRef = useRef<symbol | null>(null);

  // Suggestions State
  const [savedQuestions, setSavedQuestions] = useState<SavedQuestion[]>(() => {
    const saved = localStorage.getItem('uni-saved-qs');
    return saved ? JSON.parse(saved) : [];
  });
  const [chapterName, setChapterName] = useState('');
  const [chapterFile, setChapterFile] = useState<File | null>(null);
  const [suggestionResults, setSuggestionResults] = useState<{previous: any[], suggestions: any[], extractedFromPdf?: any[]} | null>(null);
  const [isAnalyzingSuggestions, setIsAnalyzingSuggestions] = useState(false);
  const analyzeCancelTokenRef = useRef<symbol | null>(null);
  const chapterFileRef = useRef<HTMLInputElement>(null);
  const [suggestionTab, setSuggestionTab] = useState<'analyze' | 'saved'>('analyze');

  // Task State
  const [tasks, setTasks] = useState<Task[]>(() => {
    const saved = localStorage.getItem('uni-tasks');
    return saved ? JSON.parse(saved) : [];
  });
  const [newTaskText, setNewTaskText] = useState('');
  const [newTaskDate, setNewTaskDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [newTaskTag, setNewTaskTag] = useState('');
  const [taskViewMode, setTaskViewMode] = useState<'list' | 'report'>('list');
  const [reportFilter, setReportFilter] = useState<'daily' | 'weekly' | 'monthly'>('daily');

  // Pomodoro State
  const [workDuration, setWorkDuration] = useState(() => {
    const saved = localStorage.getItem('uni-work-duration');
    return saved ? parseInt(saved, 10) : 25;
  });
  const [breakDuration, setBreakDuration] = useState(() => {
    const saved = localStorage.getItem('uni-break-duration');
    return saved ? parseInt(saved, 10) : 5;
  });
  const [timeLeft, setTimeLeft] = useState(workDuration * 60);
  const [isActive, setIsActive] = useState(false);
  const [isWork, setIsWork] = useState(true);
  const [showPomodoroSettings, setShowPomodoroSettings] = useState(false);

  // Routine State
  const [routines, setRoutines] = useState<RoutineItem[]>(() => {
    const saved = localStorage.getItem('uni-routines');
    return saved ? JSON.parse(saved) : [];
  });
  const [isAddingRoutine, setIsAddingRoutine] = useState(false);
  const [newRoutine, setNewRoutine] = useState<Partial<RoutineItem>>({ dayOfWeek: new Date().getDay(), type: 'class' });
  const [currentTime, setCurrentTime] = useState(new Date());

  // AI Tutor State
  const [messages, setMessages] = useState<Message[]>(() => {
    const saved = localStorage.getItem('uni-ai-chat');
    return saved ? JSON.parse(saved) : [
      { role: 'model', text: 'হ্যালো! আমি আপনার এআই স্টাডি অ্যাসিস্ট্যান্ট। আপনার পড়াশোনার যেকোনো বিষয়ে সাহায্য করতে আমি প্রস্তুত। আজ কী শিখতে চান?' }
    ];
  });
  const [studyMode, setStudyMode] = useState<'general' | 'math' | 'history' | 'science' | 'literature'>('general');
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [selectedAiFiles, setSelectedAiFiles] = useState<File[]>([]);
  const aiFileInputRef = useRef<HTMLInputElement>(null);
  const chatRef = useRef<any>(null);
  const aiRef = useRef<any>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Game State
  const [activeGame, setActiveGame] = useState<'memory' | 'tictactoe' | 'reaction' | 'typing' | 'math' | 'scramble' | 'colormatch' | 'ludo'>('memory');
  
  // Memory Match State
  const [cards, setCards] = useState<{ id: number; icon: string; isFlipped: boolean; isMatched: boolean }[]>([]);
  const [flippedCards, setFlippedCards] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [gameWon, setGameWon] = useState(false);

  const EMOJIS = ['🚀', '🧠', '📚', '🎯', '💡', '🎨', '⚡', '🌟'];

  const initializeGame = () => {
    const shuffledCards = [...EMOJIS, ...EMOJIS]
      .sort(() => Math.random() - 0.5)
      .map((icon, index) => ({
        id: index,
        icon,
        isFlipped: false,
        isMatched: false,
      }));
    setCards(shuffledCards);
    setFlippedCards([]);
    setMoves(0);
    setGameWon(false);
  };

  // Tic-Tac-Toe State
  const [board, setBoard] = useState<(string | null)[]>(Array(9).fill(null));
  const [xIsNext, setXIsNext] = useState(true);
  const [tttWinner, setTttWinner] = useState<string | null>(null);

  const handleTttClick = (index: number) => {
    if (board[index] || tttWinner) return;
    const newBoard = [...board];
    newBoard[index] = xIsNext ? 'X' : 'O';
    setBoard(newBoard);
    setXIsNext(!xIsNext);
    
    // Check winner
    const lines = [
      [0, 1, 2], [3, 4, 5], [6, 7, 8],
      [0, 3, 6], [1, 4, 7], [2, 5, 8],
      [0, 4, 8], [2, 4, 6]
    ];
    for (let i = 0; i < lines.length; i++) {
      const [a, b, c] = lines[i];
      if (newBoard[a] && newBoard[a] === newBoard[b] && newBoard[a] === newBoard[c]) {
        setTttWinner(newBoard[a]);
        return;
      }
    }
    if (!newBoard.includes(null)) {
      setTttWinner('Draw');
    }
  };

  const resetTtt = () => {
    setBoard(Array(9).fill(null));
    setXIsNext(true);
    setTttWinner(null);
  };

  // Reaction Time State
  const [reactionState, setReactionState] = useState<'idle' | 'waiting' | 'ready' | 'clicked' | 'tooEarly'>('idle');
  const [reactionTime, setReactionTime] = useState<number | null>(null);
  const reactionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const reactionStartTimeRef = useRef<number>(0);

  // Typing Test State
  const [typingState, setTypingState] = useState<'idle' | 'playing' | 'finished'>('idle');
  const [typingText, setTypingText] = useState('');
  const [typingInput, setTypingInput] = useState('');
  const [typingStartTime, setTypingStartTime] = useState<number | null>(null);
  const [typingWpm, setTypingWpm] = useState<number | null>(null);
  const [typingAccuracy, setTypingAccuracy] = useState<number | null>(null);

  const TYPING_TEXTS = [
    "The quick brown fox jumps over the lazy dog.",
    "Success is not final, failure is not fatal: it is the courage to continue that counts.",
    "Education is the most powerful weapon which you can use to change the world.",
    "The only way to do great work is to love what you do.",
    "Believe you can and you're halfway there."
  ];

  const startTypingTest = () => {
    const randomText = TYPING_TEXTS[Math.floor(Math.random() * TYPING_TEXTS.length)];
    setTypingText(randomText);
    setTypingInput('');
    setTypingStartTime(Date.now());
    setTypingState('playing');
    setTypingWpm(null);
    setTypingAccuracy(null);
  };

  const handleTypingChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (typingState !== 'playing') return;
    
    const value = e.target.value;
    setTypingInput(value);

    if (value === typingText) {
      const endTime = Date.now();
      const timeInMinutes = (endTime - (typingStartTime || endTime)) / 60000;
      const words = typingText.split(' ').length;
      const wpm = Math.round(words / timeInMinutes);
      
      // Calculate accuracy
      let correctChars = 0;
      for (let i = 0; i < typingText.length; i++) {
        if (value[i] === typingText[i]) correctChars++;
      }
      const accuracy = Math.round((correctChars / typingText.length) * 100);

      setTypingWpm(wpm);
      setTypingAccuracy(accuracy);
      setTypingState('finished');
    }
  };

  // Quick Math State
  const [mathState, setMathState] = useState<'idle' | 'playing' | 'finished'>('idle');
  const [mathScore, setMathScore] = useState(0);
  const [mathQuestion, setMathQuestion] = useState('');
  const [mathAnswer, setMathAnswer] = useState<number | null>(null);
  const [mathInput, setMathInput] = useState('');
  const [mathTimeLeft, setMathTimeLeft] = useState(30);
  const mathTimerRef = useRef<NodeJS.Timeout | null>(null);

  const generateMathQuestion = () => {
    const ops = ['+', '-', '*'];
    const op = ops[Math.floor(Math.random() * ops.length)];
    let num1, num2, answer;
    
    if (op === '+') {
      num1 = Math.floor(Math.random() * 50) + 10;
      num2 = Math.floor(Math.random() * 50) + 10;
      answer = num1 + num2;
    } else if (op === '-') {
      num1 = Math.floor(Math.random() * 50) + 20;
      num2 = Math.floor(Math.random() * num1);
      answer = num1 - num2;
    } else {
      num1 = Math.floor(Math.random() * 12) + 2;
      num2 = Math.floor(Math.random() * 12) + 2;
      answer = num1 * num2;
    }
    
    setMathQuestion(`${num1} ${op === '*' ? '×' : op} ${num2}`);
    setMathAnswer(answer);
  };

  const startMathGame = () => {
    setMathScore(0);
    setMathTimeLeft(30);
    setMathInput('');
    generateMathQuestion();
    setMathState('playing');
    
    if (mathTimerRef.current) clearInterval(mathTimerRef.current);
    mathTimerRef.current = setInterval(() => {
      setMathTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(mathTimerRef.current!);
          setMathState('finished');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleMathSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mathState !== 'playing') return;
    
    if (parseInt(mathInput) === mathAnswer) {
      setMathScore(s => s + 1);
      setMathInput('');
      generateMathQuestion();
    } else {
      setMathInput('');
    }
  };

  // Word Scramble State
  const [scrambleState, setScrambleState] = useState<'idle' | 'playing' | 'finished'>('idle');
  const [scrambleScore, setScrambleScore] = useState(0);
  const [scrambleWord, setScrambleWord] = useState('');
  const [scrambleScrambled, setScrambleScrambled] = useState('');
  const [scrambleInput, setScrambleInput] = useState('');
  const [scrambleTimeLeft, setScrambleTimeLeft] = useState(60);
  const scrambleTimerRef = useRef<NodeJS.Timeout | null>(null);

  const SCRAMBLE_WORDS = ['REACT', 'TYPESCRIPT', 'JAVASCRIPT', 'PROGRAMMING', 'COMPUTER', 'SCIENCE', 'ALGORITHM', 'DATABASE', 'NETWORK', 'INTERFACE', 'COMPONENT', 'VARIABLE', 'FUNCTION', 'PROMISE', 'ASYNC', 'DESIGN', 'SYSTEM', 'SERVER', 'CLIENT', 'BROWSER'];

  const generateScrambleWord = () => {
    const word = SCRAMBLE_WORDS[Math.floor(Math.random() * SCRAMBLE_WORDS.length)];
    setScrambleWord(word);
    
    let scrambled = word;
    while (scrambled === word && word.length > 1) {
      scrambled = word.split('').sort(() => Math.random() - 0.5).join('');
    }
    setScrambleScrambled(scrambled);
  };

  const startScrambleGame = () => {
    setScrambleScore(0);
    setScrambleTimeLeft(60);
    setScrambleInput('');
    generateScrambleWord();
    setScrambleState('playing');
    
    if (scrambleTimerRef.current) clearInterval(scrambleTimerRef.current);
    scrambleTimerRef.current = setInterval(() => {
      setScrambleTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(scrambleTimerRef.current!);
          setScrambleState('finished');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleScrambleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (scrambleState !== 'playing') return;
    
    if (scrambleInput.toUpperCase().trim() === scrambleWord) {
      setScrambleScore(s => s + 1);
      setScrambleInput('');
      generateScrambleWord();
    } else {
      setScrambleInput('');
    }
  };

  // Color Match State
  const [colorMatchState, setColorMatchState] = useState<'idle' | 'playing' | 'finished'>('idle');
  const [colorMatchScore, setColorMatchScore] = useState(0);
  const [colorMatchWord, setColorMatchWord] = useState('');
  const [colorMatchColorClass, setColorMatchColorClass] = useState('');
  const [colorMatchIsMatch, setColorMatchIsMatch] = useState(false);
  const [colorMatchTimeLeft, setColorMatchTimeLeft] = useState(30);
  const colorMatchTimerRef = useRef<NodeJS.Timeout | null>(null);

  const COLORS = [
    { name: 'RED', class: 'text-red-500' },
    { name: 'BLUE', class: 'text-blue-500' },
    { name: 'GREEN', class: 'text-emerald-500' },
    { name: 'YELLOW', class: 'text-yellow-500' },
    { name: 'PURPLE', class: 'text-purple-500' },
    { name: 'ORANGE', class: 'text-orange-500' }
  ];

  const generateColorMatch = () => {
    const isMatch = Math.random() > 0.5;
    const wordObj = COLORS[Math.floor(Math.random() * COLORS.length)];
    
    let colorObj;
    if (isMatch) {
      colorObj = wordObj;
    } else {
      colorObj = COLORS[Math.floor(Math.random() * COLORS.length)];
      while (colorObj.name === wordObj.name) {
        colorObj = COLORS[Math.floor(Math.random() * COLORS.length)];
      }
    }
    
    setColorMatchWord(wordObj.name);
    setColorMatchColorClass(colorObj.class);
    setColorMatchIsMatch(isMatch);
  };

  const startColorMatchGame = () => {
    setColorMatchScore(0);
    setColorMatchTimeLeft(30);
    generateColorMatch();
    setColorMatchState('playing');
    
    if (colorMatchTimerRef.current) clearInterval(colorMatchTimerRef.current);
    colorMatchTimerRef.current = setInterval(() => {
      setColorMatchTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(colorMatchTimerRef.current!);
          setColorMatchState('finished');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleColorMatchAnswer = (answerIsMatch: boolean) => {
    if (colorMatchState !== 'playing') return;
    
    if (answerIsMatch === colorMatchIsMatch) {
      setColorMatchScore(s => s + 1);
      generateColorMatch();
    } else {
      setColorMatchScore(s => Math.max(0, s - 1));
      generateColorMatch();
    }
  };

  const startReactionTest = () => {
    setReactionState('waiting');
    setReactionTime(null);
    if (reactionTimeoutRef.current) clearTimeout(reactionTimeoutRef.current);
    
    const delay = Math.floor(Math.random() * 3000) + 2000; // 2-5 seconds
    reactionTimeoutRef.current = setTimeout(() => {
      setReactionState('ready');
      reactionStartTimeRef.current = Date.now();
    }, delay);
  };

  const handleReactionClick = () => {
    if (reactionState === 'idle') {
      startReactionTest();
    } else if (reactionState === 'waiting') {
      if (reactionTimeoutRef.current) clearTimeout(reactionTimeoutRef.current);
      setReactionState('tooEarly');
    } else if (reactionState === 'ready') {
      const time = Date.now() - reactionStartTimeRef.current;
      setReactionTime(time);
      setReactionState('clicked');
    } else if (reactionState === 'clicked' || reactionState === 'tooEarly') {
      startReactionTest();
    }
  };

  useEffect(() => {
    return () => {
      if (reactionTimeoutRef.current) clearTimeout(reactionTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (activeTab === 'game' && cards.length === 0) {
      initializeGame();
    }
  }, [activeTab]);

  const handleCardClick = (id: number) => {
    if (flippedCards.length === 2) return;
    if (cards[id].isFlipped || cards[id].isMatched) return;

    const newFlipped = [...flippedCards, id];
    setFlippedCards(newFlipped);
    
    setCards(prev => prev.map(card => 
      card.id === id ? { ...card, isFlipped: true } : card
    ));

    if (newFlipped.length === 2) {
      setMoves(m => m + 1);
      const [firstId, secondId] = newFlipped;
      
      if (cards[firstId].icon === cards[secondId].icon) {
        setTimeout(() => {
          setCards(prev => prev.map(card => 
            card.id === firstId || card.id === secondId 
              ? { ...card, isMatched: true } 
              : card
          ));
          setFlippedCards([]);
        }, 500);
      } else {
        setTimeout(() => {
          setCards(prev => prev.map(card => 
            card.id === firstId || card.id === secondId 
              ? { ...card, isFlipped: false } 
              : card
          ));
          setFlippedCards([]);
        }, 1000);
      }
    }
  };

  useEffect(() => {
    if (cards.length > 0 && cards.every(card => card.isMatched)) {
      setGameWon(true);
    }
  }, [cards]);

  // --- Effects ---

  // Save tasks
  useEffect(() => {
    localStorage.setItem('uni-tasks', JSON.stringify(tasks));
  }, [tasks]);

  // Save routines
  useEffect(() => {
    localStorage.setItem('uni-routines', JSON.stringify(routines));
  }, [routines]);

  // Save files
  useEffect(() => {
    localStorage.setItem('uni-files', JSON.stringify(files));
  }, [files]);

  // Save AI chat
  useEffect(() => {
    localStorage.setItem('uni-ai-chat', JSON.stringify(messages));
  }, [messages]);

  // Save formulas
  useEffect(() => {
    localStorage.setItem('uni-formulas', JSON.stringify(formulas));
  }, [formulas]);

  // Save previous questions & suggestions
  useEffect(() => {
    localStorage.setItem('uni-prev-qs', JSON.stringify(prevQuestions));
  }, [prevQuestions]);

  useEffect(() => {
    localStorage.setItem('uni-saved-qs', JSON.stringify(savedQuestions));
  }, [savedQuestions]);

  // Current time for routine countdown
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Save Pomodoro Settings
  useEffect(() => {
    localStorage.setItem('uni-work-duration', workDuration.toString());
  }, [workDuration]);

  useEffect(() => {
    localStorage.setItem('uni-break-duration', breakDuration.toString());
  }, [breakDuration]);

  // Pomodoro Timer Logic
  useEffect(() => {
    let interval: any = null;
    if (isActive && timeLeft > 0) {
      interval = setInterval(() => setTimeLeft(t => t - 1), 1000);
    } else if (timeLeft === 0) {
      setIsActive(false);
      if (isWork) {
        setIsWork(false);
        setTimeLeft(breakDuration * 60);
        alert(`Work session complete! Take a ${breakDuration}-minute break.`);
      } else {
        setIsWork(true);
        setTimeLeft(workDuration * 60);
        alert("Break over! Time to focus.");
      }
    }
    return () => clearInterval(interval);
  }, [isActive, timeLeft, isWork, workDuration, breakDuration]);

  // Initialize AI Chat
  useEffect(() => {
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      aiRef.current = ai;
      
      // Format history for the SDK
      let validHistory = [...messages];
      // Remove leading model messages as history must start with user
      while (validHistory.length > 0 && validHistory[0].role !== 'user') {
        validHistory.shift();
      }
      
      const history = validHistory.map(msg => ({
        role: msg.role === 'user' ? 'user' : 'model',
        parts: [{ text: msg.text || (msg.attachments && msg.attachments.length > 0 ? `[Attached files: ${msg.attachments.map(a => a.name).join(', ')}]` : '') }]
      }));
      
      // Ensure history alternates between user and model
      const alternatingHistory = [];
      let expectedRole = 'user';
      for (const msg of history) {
        if (msg.role === expectedRole) {
          alternatingHistory.push(msg);
          expectedRole = expectedRole === 'user' ? 'model' : 'user';
        }
      }

      let modeInstruction = "";
      switch (studyMode) {
        case 'math':
          modeInstruction = "You are in Math Mode. Tailor your explanations to mathematics, focusing on algebraic, geometric, or calculus examples where applicable. Use step-by-step problem solving and clearly state formulas.";
          break;
        case 'history':
          modeInstruction = "You are in History Mode. Tailor your explanations to history, focusing on historical context, timelines, causes and effects, and significant figures. Provide dates and locations where relevant.";
          break;
        case 'science':
          modeInstruction = "You are in Science Mode. Tailor your explanations to scientific disciplines (physics, chemistry, biology). Focus on the scientific method, empirical evidence, and clear definitions of scientific terms.";
          break;
        case 'literature':
          modeInstruction = "You are in Literature Mode. Tailor your explanations to literature, focusing on themes, character analysis, literary devices, and historical context of the works.";
          break;
        default:
          modeInstruction = "You are in General Study Mode. Provide well-rounded explanations suitable for a variety of subjects.";
      }

      chatRef.current = ai.chats.create({
        model: "gemini-3-flash-preview",
        config: {
          systemInstruction: `You are a helpful, encouraging, and highly knowledgeable university tutor. You help students understand complex topics, summarize notes, and prepare for exams. Answer clearly and concisely. Provide step-by-step explanations for complex problems, breaking them down into easily understandable parts. You can speak Bengali if the user asks or if it's appropriate. Provide structured answers with bullet points when explaining concepts. ${modeInstruction}`
        },
        history: alternatingHistory as any
      });
    } catch (e) {
      console.error("Failed to initialize AI:", e);
    }
  }, [studyMode]); // Re-initialize when study mode changes

  // Scroll to bottom of chat
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // --- Handlers ---

  const addTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskText.trim() || !newTaskDate) return;
    setTasks([{ id: Date.now().toString(), text: newTaskText, completed: false, createdAt: Date.now(), dueDate: newTaskDate, tag: newTaskTag.trim() }, ...tasks]);
    setNewTaskText('');
    setNewTaskTag('');
  };

  const toggleTask = (id: string) => {
    setTasks(tasks.map(t => t.id === id ? { ...t, completed: !t.completed } : t));
  };

  const deleteTask = (id: string) => {
    setTasks(tasks.filter(t => t.id !== id));
  };

  const clearCompletedTasks = () => {
    const completedCount = tasks.filter(t => t.completed).length;
    if (completedCount === 0) return;
    
    if (window.confirm(`Are you sure you want to delete ${completedCount} completed task(s)?`)) {
      setTasks(tasks.filter(t => !t.completed));
    }
  };

  const toggleTimer = () => setIsActive(!isActive);
  
  const resetTimer = () => {
    setIsActive(false);
    setIsWork(true);
    setTimeLeft(workDuration * 60);
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          // Remove the data URL prefix (e.g., "data:image/jpeg;base64,")
          const base64String = reader.result.split(',')[1];
          resolve(base64String);
        } else {
          reject(new Error('Failed to convert file to base64'));
        }
      };
      reader.onerror = error => reject(error);
    });
  };

  const extractTextFromPdf = async (file: File): Promise<string> => {
    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      let fullText = '';
      
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        const pageText = textContent.items.map((item: any) => item.str).join(' ');
        fullText += pageText + '\n\n';
      }
      return fullText;
    } catch (error) {
      console.error("Error extracting text from PDF:", error);
      return "";
    }
  };

  const extractFormulas = async (file: File, fileId: string) => {
    if (!aiRef.current || file.type !== 'application/pdf') return;
    
    setIsExtracting(prev => ({ ...prev, [fileId]: true }));
    try {
      const parts: any[] = [];
      const pdfText = await extractTextFromPdf(file);
      
      if (pdfText.trim()) {
        parts.push({ text: `Here is the content of the document:\n\n${pdfText.substring(0, 30000)}` });
      } else {
        const base64Data = await fileToBase64(file);
        parts.push({ inlineData: { mimeType: file.type, data: base64Data } });
      }
      
      parts.push({ text: "Extract all mathematical, scientific, or important formulas from this document. Format the output as a clean Markdown list of formulas with brief explanations. CRITICAL: You MUST use LaTeX syntax wrapped in $ for inline math and $$ for block math equations. If there are no formulas, return 'NO_FORMULAS_FOUND'." });

      const response = await aiRef.current.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: { parts }
      });
      const text = response.text || '';
      if (text && !text.includes('NO_FORMULAS_FOUND')) {
        setFormulas(prev => {
          const filtered = prev.filter(f => f.fileId !== fileId);
          return [{
            id: Date.now().toString(),
            fileId,
            fileName: file.name,
            content: text,
            createdAt: Date.now()
          }, ...filtered];
        });
      }
    } catch (error) {
      console.error("Formula extraction failed", error);
    } finally {
      setIsExtracting(prev => ({ ...prev, [fileId]: false }));
    }
  };

  const handlePrevQUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || !e.target.files[0]) return;
    if (!pqSubject.trim() || !pqYear.trim()) {
      alert("Please enter subject and year first.");
      if (pqFileRef.current) pqFileRef.current.value = '';
      return;
    }
    const file = e.target.files[0];
    const newPq: PrevQuestion = {
      id: Date.now().toString(),
      subject: pqSubject,
      year: pqYear,
      fileName: file.name,
      fileUrl: URL.createObjectURL(file),
      type: file.type,
      createdAt: Date.now(),
      isFolder: false,
      parentId: currentPqFolderId
    };
    setPrevQuestions(prev => [newPq, ...prev]);
    setPqSubject('');
    setPqYear('');
    if (pqFileRef.current) pqFileRef.current.value = '';
  };

  const createPqFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPqFolderName.trim()) return;
    
    const newFolder: PrevQuestion = {
      id: Date.now().toString(),
      subject: newPqFolderName,
      year: '',
      fileName: newPqFolderName,
      fileUrl: '',
      type: 'folder',
      createdAt: Date.now(),
      isFolder: true,
      parentId: currentPqFolderId
    };
    
    setPrevQuestions(prev => [newFolder, ...prev]);
    setNewPqFolderName('');
    setIsCreatingPqFolder(false);
  };

  const navigatePqUp = () => {
    if (!currentPqFolderId) return;
    const currentFolder = prevQuestions.find(f => f.id === currentPqFolderId);
    setCurrentPqFolderId(currentFolder?.parentId || null);
  };

  const getCurrentPqFolderName = () => {
    if (!currentPqFolderId) return 'Previous Questions';
    const folder = prevQuestions.find(f => f.id === currentPqFolderId);
    return folder ? folder.fileName : 'Previous Questions';
  };

  const analyzePqFolder = async () => {
    if (!aiRef.current) return;
    
    // Get all files in the current folder
    const filesInFolder = prevQuestions.filter(q => (q.parentId || null) === currentPqFolderId && !q.isFolder);
    
    if (filesInFolder.length === 0) {
      alert("No files found in this folder to analyze.");
      return;
    }
    
    // Limit to 3 files to avoid payload too large errors
    const filesToAnalyze = filesInFolder.slice(0, 3);
    if (filesInFolder.length > 3) {
      alert("Only the first 3 files will be analyzed to avoid network limits.");
    }
    
    setIsAnalyzingPqFolder(true);
    setPqFolderAnalysisResults(null);
    
    const currentToken = Symbol('cancel');
    pqAnalyzeCancelTokenRef.current = currentToken;

    try {
      const parts: any[] = [];
      
      for (const file of filesToAnalyze) {
        // fileUrl is a base64 string like "data:application/pdf;base64,..."
        const match = file.fileUrl.match(/^data:(.+);base64,(.+)$/);
        if (match) {
          const mimeType = match[1];
          const base64Data = match[2];
          
          if (mimeType === 'application/pdf') {
            try {
              // Convert base64 back to File/Blob to extract text
              const byteCharacters = atob(base64Data);
              const byteNumbers = new Array(byteCharacters.length);
              for (let i = 0; i < byteCharacters.length; i++) {
                byteNumbers[i] = byteCharacters.charCodeAt(i);
              }
              const byteArray = new Uint8Array(byteNumbers);
              const blob = new Blob([byteArray], { type: mimeType });
              const pdfFile = new File([blob], file.fileName, { type: mimeType });
              
              const pdfText = await extractTextFromPdf(pdfFile);
              if (pdfText.trim()) {
                parts.push({ text: `Content from ${file.fileName} (${file.year || 'Unknown Year'}):\n\n${pdfText.substring(0, 15000)}` });
              } else {
                parts.push({ inlineData: { mimeType, data: base64Data } });
              }
            } catch (e) {
              parts.push({ inlineData: { mimeType, data: base64Data } });
            }
          } else {
            parts.push({ inlineData: { mimeType, data: base64Data } });
          }
        }
      }
      
      const folderName = getCurrentPqFolderName();
      parts.push({ text: `Analyze these previous year question papers for the subject/folder: "${folderName}". Based on standard university/board exam patterns, provide: 1. A comprehensive list of ALL major previous year questions present in these documents (with the year and brief answers). 2. 3-5 highly probable new suggestion questions (with brief answers). CRITICAL: You MUST use LaTeX syntax wrapped in $ for inline math and $$ for block math equations. Return ONLY a valid JSON object.` });

      const response = await aiRef.current.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: { parts },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              previous: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    year: { type: Type.STRING },
                    answer: { type: Type.STRING }
                  }
                }
              },
              suggestions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    answer: { type: Type.STRING }
                  }
                }
              }
            }
          }
        }
      });

      // Check if canceled
      if (pqAnalyzeCancelTokenRef.current !== currentToken) return;

      let text = response.text || '';
      if (text.startsWith('```json')) {
        text = text.replace(/^```json\n/, '').replace(/\n```$/, '');
      } else if (text.startsWith('```')) {
        text = text.replace(/^```\n/, '').replace(/\n```$/, '');
      }
      
      const data = JSON.parse(text);
      setPqFolderAnalysisResults(data);
    } catch (error) {
      if (pqAnalyzeCancelTokenRef.current === currentToken) {
        console.error("Analysis failed", error);
        alert("Failed to analyze folder. The files might be too large or there was a network error.");
      }
    } finally {
      if (pqAnalyzeCancelTokenRef.current === currentToken) {
        setIsAnalyzingPqFolder(false);
        pqAnalyzeCancelTokenRef.current = null;
      }
    }
  };

  const cancelPqAnalysis = () => {
    pqAnalyzeCancelTokenRef.current = Symbol('cancel');
    setIsAnalyzingPqFolder(false);
  };

  const analyzeChapter = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!chapterName.trim() && !chapterFile) return;
    if (!aiRef.current) return;
    
    if (chapterFile && chapterFile.size > 4 * 1024 * 1024) {
      alert("The attached file is too large. Please upload a file smaller than 4MB to avoid network errors.");
      return;
    }
    
    setIsAnalyzingSuggestions(true);
    setSuggestionResults(null);
    
    const currentToken = Symbol('cancel');
    analyzeCancelTokenRef.current = currentToken;

    try {
      const parts: any[] = [];
      let pdfText = '';
      if (chapterFile) {
        if (chapterFile.type === 'application/pdf') {
          pdfText = await extractTextFromPdf(chapterFile);
          if (pdfText.trim()) {
            parts.push({ text: `Here is the content of the attached PDF document:\n\n${pdfText.substring(0, 30000)}` }); // Limit text to avoid token limits
          } else {
            // Fallback to base64 if text extraction fails
            const base64Data = await fileToBase64(chapterFile);
            parts.push({ inlineData: { mimeType: chapterFile.type, data: base64Data } });
          }
        } else {
          const base64Data = await fileToBase64(chapterFile);
          parts.push({ inlineData: { mimeType: chapterFile.type, data: base64Data } });
        }
      }
      parts.push({ text: `Analyze the chapter/topic: "${chapterName}". Based on standard university/board exam patterns, provide: 1. A comprehensive list of ALL major previous year questions that usually come from this topic (with the year and brief answers). 2. 3-5 highly probable new suggestion questions (with brief answers). 3. If a document/PDF is attached, extract the actual questions present in the document and provide them in the 'extractedFromPdf' array (with brief answers). If no document is attached, leave it empty. CRITICAL: You MUST use LaTeX syntax wrapped in $ for inline math and $$ for block math equations. Return ONLY a valid JSON object.` });

      const response = await aiRef.current.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: { parts },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              previous: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    year: { type: Type.STRING },
                    answer: { type: Type.STRING }
                  }
                }
              },
              suggestions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    answer: { type: Type.STRING }
                  }
                }
              },
              extractedFromPdf: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    answer: { type: Type.STRING },
                    source: { type: Type.STRING }
                  }
                }
              }
            }
          }
        }
      });

      // Check if canceled
      if (analyzeCancelTokenRef.current !== currentToken) return;

      let text = response.text || '';
      if (text.startsWith('```json')) {
        text = text.replace(/^```json\n/, '').replace(/\n```$/, '');
      } else if (text.startsWith('```')) {
        text = text.replace(/^```\n/, '').replace(/\n```$/, '');
      }
      
      const data = JSON.parse(text);
      setSuggestionResults(data);
    } catch (error) {
      if (analyzeCancelTokenRef.current === currentToken) {
        console.error("Analysis failed", error);
        alert("Failed to analyze chapter. The file might be too large or there was a network error.");
      }
    } finally {
      if (analyzeCancelTokenRef.current === currentToken) {
        setIsAnalyzingSuggestions(false);
        analyzeCancelTokenRef.current = null;
      }
    }
  };

  const cancelAnalysis = () => {
    analyzeCancelTokenRef.current = Symbol('cancel');
    setIsAnalyzingSuggestions(false);
  };

  const saveQuestion = (q: any, type: 'previous' | 'suggestion') => {
    setSavedQuestions(prev => [{
      id: Date.now().toString() + Math.random().toString(36).substr(2, 5),
      question: q.question,
      answer: q.answer,
      year: q.year,
      type
    }, ...prev]);
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!input.trim() && selectedAiFiles.length === 0) || !aiRef.current) return;
    
    const userMsg = input;
    const currentFiles = [...selectedAiFiles];
    
    setInput('');
    setSelectedAiFiles([]);
    
    const newMessage: Message = { role: 'user', text: userMsg };
    if (currentFiles.length > 0) {
      newMessage.attachments = currentFiles.map(file => ({
        name: file.name,
        type: file.type,
        url: URL.createObjectURL(file)
      }));
    }
    
    setMessages(prev => [...prev, newMessage]);
    setIsLoading(true);
    
    try {
      let responseText = '';
      
      if (currentFiles.length > 0) {
        // If there's a file, we need to use generateContent instead of chat for multimodal input
        const parts: any[] = [];
        
        for (const file of currentFiles) {
          if (file.type === 'application/pdf') {
            const pdfText = await extractTextFromPdf(file);
            if (pdfText.trim()) {
              parts.push({ text: `Content from ${file.name}:\n\n${pdfText.substring(0, 15000)}` });
            } else {
              const base64Data = await fileToBase64(file);
              parts.push({
                inlineData: {
                  mimeType: file.type,
                  data: base64Data
                }
              });
            }
          } else {
            const base64Data = await fileToBase64(file);
            parts.push({
              inlineData: {
                mimeType: file.type,
                data: base64Data
              }
            });
          }
        }
        
        if (userMsg.trim()) {
          parts.push({ text: userMsg });
        } else {
          parts.push({ text: "Please analyze these files." });
        }

        const response = await aiRef.current.models.generateContent({
          model: "gemini-3-flash-preview",
          contents: { parts },
        });
        responseText = response.text || '';
        
        // Add the interaction to the chat history manually so future turns have context
        // Note: The SDK's chat history management might not perfectly sync with manual generateContent calls,
        // but this provides the immediate response.
      } else {
        // Standard text-only chat
        // Re-initialize chat if it's missing
        if (!chatRef.current) {
          let modeInstruction = "";
          switch (studyMode) {
            case 'math': modeInstruction = "You are in Math Mode. Tailor your explanations to mathematics, focusing on algebraic, geometric, or calculus examples where applicable. Use step-by-step problem solving and clearly state formulas."; break;
            case 'history': modeInstruction = "You are in History Mode. Tailor your explanations to history, focusing on historical context, timelines, causes and effects, and significant figures. Provide dates and locations where relevant."; break;
            case 'science': modeInstruction = "You are in Science Mode. Tailor your explanations to scientific disciplines (physics, chemistry, biology). Focus on the scientific method, empirical evidence, and clear definitions of scientific terms."; break;
            case 'literature': modeInstruction = "You are in Literature Mode. Tailor your explanations to literature, focusing on themes, character analysis, literary devices, and historical context of the works."; break;
            default: modeInstruction = "You are in General Study Mode. Provide well-rounded explanations suitable for a variety of subjects.";
          }
          chatRef.current = aiRef.current.chats.create({
            model: "gemini-3-flash-preview",
            config: {
              systemInstruction: `You are a helpful, encouraging, and highly knowledgeable university tutor. You help students understand complex topics, summarize notes, and prepare for exams. Answer clearly and concisely. Provide step-by-step explanations for complex problems, breaking them down into easily understandable parts. You can speak Bengali if the user asks or if it's appropriate. Provide structured answers with bullet points when explaining concepts. ${modeInstruction}`
            }
          });
        }
        const response = await chatRef.current.sendMessage({ message: userMsg });
        responseText = response.text || '';
      }
      
      setMessages(prev => [...prev, { role: 'model', text: responseText }]);
    } catch (error) {
      console.error(error);
      setMessages(prev => [...prev, { role: 'model', text: "দুঃখিত, একটি সমস্যা হয়েছে। আবার চেষ্টা করুন।" }]);
    }
    setIsLoading(false);
  };

  const handleAiFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setSelectedAiFiles(prev => [...prev, ...Array.from(e.target.files!)]);
    }
  };

  const handleFileUpload = (uploadedFiles: FileList | null) => {
    if (!uploadedFiles) return;
    const newUploads = Array.from(uploadedFiles).map(file => ({
      id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
      name: file.name,
      size: file.size,
      type: file.type,
      progress: 0,
      originalFile: file,
      targetFolderId: currentFolderId
    }));

    setUploadingFiles(prev => [...prev, ...newUploads]);

    newUploads.forEach(upload => {
      let currentProgress = 0;
      const interval = setInterval(() => {
        currentProgress += Math.random() * 20 + 10; // Increment by 10-30%
        if (currentProgress >= 100) {
          currentProgress = 100;
          clearInterval(interval);
          
          setFiles(prev => [{
            id: upload.id,
            name: upload.name,
            size: upload.size,
            type: upload.type,
            url: URL.createObjectURL(upload.originalFile),
            createdAt: Date.now(),
            isFolder: false,
            parentId: upload.targetFolderId
          }, ...prev]);
          
          setUploadingFiles(prev => prev.filter(f => f.id !== upload.id));

          // Auto-extract formulas if it's a PDF
          if (upload.type === 'application/pdf') {
            extractFormulas(upload.originalFile, upload.id);
          }
        } else {
          setUploadingFiles(prev => prev.map(f => f.id === upload.id ? { ...f, progress: currentProgress } : f));
        }
      }, 300);
    });
  };

  const createFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    const newFolder: StudyFile = {
      id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
      name: newFolderName,
      size: 0,
      type: 'folder',
      url: '',
      createdAt: Date.now(),
      isFolder: true,
      parentId: currentFolderId
    };
    setFiles(prev => [newFolder, ...prev]);
    setNewFolderName('');
    setIsCreatingFolder(false);
  };

  const addLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLinkName.trim() || !newLinkUrl.trim()) return;
    const newLink: StudyFile = {
      id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
      name: newLinkName,
      size: 0,
      type: 'video-link',
      url: newLinkUrl,
      createdAt: Date.now(),
      isFolder: false,
      parentId: currentFolderId
    };
    setFiles(prev => [newLink, ...prev]);
    setNewLinkName('');
    setNewLinkUrl('');
    setIsAddingLink(false);
  };

  const navigateUp = () => {
    if (!currentFolderId) return;
    const currentFolder = files.find(f => f.id === currentFolderId);
    setCurrentFolderId(currentFolder?.parentId || null);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    handleFileUpload(e.dataTransfer.files);
  };

  const deleteFile = (id: string) => {
    setFiles(prev => {
      const getIdsToDelete = (folderId: string): string[] => {
        const children = prev.filter(f => f.parentId === folderId);
        return [folderId, ...children.flatMap(c => getIdsToDelete(c.id))];
      };
      const idsToDelete = getIdsToDelete(id);
      return prev.filter(f => !idsToDelete.includes(f.id));
    });
  };

  const addRoutine = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoutine.title || !newRoutine.startTime || !newRoutine.endTime) return;
    setRoutines(prev => [...prev, { 
      id: Date.now().toString(), 
      title: newRoutine.title!, 
      dayOfWeek: newRoutine.dayOfWeek ?? 0, 
      startTime: newRoutine.startTime!, 
      endTime: newRoutine.endTime!,
      type: newRoutine.type as any || 'class'
    }]);
    setIsAddingRoutine(false);
    setNewRoutine({ dayOfWeek: new Date().getDay(), type: 'class' });
  };

  const deleteRoutine = (id: string) => {
    setRoutines(prev => prev.filter(r => r.id !== id));
  };

  const downloadFormulaPdf = async (formula: Formula, elementId: string) => {
    const element = document.getElementById(elementId);
    if (!element) {
      // Fallback if element not found
      const doc = new jsPDF();
      doc.setFontSize(20);
      doc.text('Formulas: ' + formula.fileName, 14, 22);
      doc.setFontSize(12);
      const splitText = doc.splitTextToSize(formula.content, 180);
      let y = 35;
      for (let i = 0; i < splitText.length; i++) {
        if (y > 280) { doc.addPage(); y = 20; }
        doc.text(splitText[i], 14, y);
        y += 7;
      }
      doc.save(`formulas-${formula.fileName.replace('.pdf', '')}.pdf`);
      return;
    }
    
    try {
      // html2canvas has issues with oklch colors (used by tailwind v4).
      // We need to create a temporary clone with safe colors to render.
      const clone = element.cloneNode(true) as HTMLElement;
      clone.style.position = 'absolute';
      clone.style.left = '-9999px';
      clone.style.top = '0';
      clone.style.width = `${element.offsetWidth}px`;
      clone.style.backgroundColor = '#ffffff';
      clone.style.color = '#000000';
      
      // Remove any tailwind classes that might cause issues and replace with inline styles
      const allElements = clone.querySelectorAll('*');
      allElements.forEach((el) => {
        const htmlEl = el as HTMLElement;
        // Strip problematic tailwind classes that might use oklch
        const classes = Array.from(htmlEl.classList);
        classes.forEach(c => {
          if (c.startsWith('text-') || c.startsWith('bg-') || c.startsWith('border-') || c.startsWith('ring-') || c.startsWith('shadow-')) {
            htmlEl.classList.remove(c);
          }
        });
        
        // Apply safe inline styles
        htmlEl.style.color = '#000000';
        if (htmlEl.tagName === 'CODE' || htmlEl.tagName === 'PRE') {
          htmlEl.style.backgroundColor = '#f3f4f6';
        }
      });

      document.body.appendChild(clone);

      const canvas = await html2canvas(clone, { 
        scale: 2, 
        useCORS: true, 
        backgroundColor: '#ffffff',
        logging: false
      });
      
      document.body.removeChild(clone);

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
      
      pdf.setFontSize(16);
      pdf.text('Formulas: ' + formula.fileName, 14, 15);
      
      let heightLeft = pdfHeight;
      let position = 20;
      let pageHeight = pdf.internal.pageSize.getHeight();
      
      pdf.addImage(imgData, 'PNG', 10, position, pdfWidth - 20, pdfHeight);
      heightLeft -= (pageHeight - 20);
      
      while (heightLeft >= 0) {
        position = heightLeft - pdfHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', 10, position, pdfWidth - 20, pdfHeight);
        heightLeft -= pageHeight;
      }
      
      pdf.save(`formulas-${formula.fileName.replace('.pdf', '')}.pdf`);
    } catch (err) {
      console.error("Error generating PDF", err);
      alert("Failed to generate PDF with formatting. Try again.");
    }
  };

  const downloadRoutinePdf = (dayIdx?: number) => {
    const doc = new jsPDF();
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    
    doc.setFontSize(20);
    doc.text(dayIdx !== undefined ? `${days[dayIdx]} Routine` : 'Weekly Routine', 14, 22);
    
    let yPos = 30;

    const daysToProcess = dayIdx !== undefined ? [dayIdx] : [0, 1, 2, 3, 4, 5, 6];
    
    daysToProcess.forEach(dIdx => {
      const dayRoutines = routines.filter(r => r.dayOfWeek === dIdx).sort((a, b) => a.startTime.localeCompare(b.startTime));
      if (dayRoutines.length === 0) return;

      if (dayIdx === undefined) {
        doc.setFontSize(14);
        doc.text(days[dIdx], 14, yPos);
        yPos += 6;
      }

      const tableData = dayRoutines.map(r => [
        `${r.startTime} - ${r.endTime}`,
        r.title,
        r.type.charAt(0).toUpperCase() + r.type.slice(1)
      ]);

      autoTable(doc, {
        startY: yPos,
        head: [['Time', 'Title', 'Type']],
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: [79, 70, 229] }, // indigo-600
        margin: { top: 10 },
      });

      yPos = (doc as any).lastAutoTable.finalY + 15;
    });

    doc.save(dayIdx !== undefined ? `routine-${days[dayIdx].toLowerCase()}.pdf` : 'weekly-routine.pdf');
  };

  const currentFiles = files.filter(f => f.parentId === currentFolderId).sort((a, b) => {
    if (a.isFolder && !b.isFolder) return -1;
    if (!a.isFolder && b.isFolder) return 1;
    return b.createdAt - a.createdAt;
  });

  const getCurrentFolderName = () => {
    if (!currentFolderId) return 'Root';
    return files.find(f => f.id === currentFolderId)?.name || 'Unknown Folder';
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const getFileIcon = (type: string, name: string) => {
    if (type === 'video-link') return <Youtube size={20} className="text-rose-500" />;
    
    const ext = name.split('.').pop()?.toLowerCase() || '';
    
    if (ext === 'pdf' || type.includes('pdf')) return <FileText size={20} className="text-red-500" />;
    if (['doc', 'docx'].includes(ext) || type.includes('word')) return <FileText size={20} className="text-blue-600" />;
    if (['xls', 'xlsx', 'csv'].includes(ext) || type.includes('spreadsheet') || type.includes('excel')) return <FileSpreadsheet size={20} className="text-emerald-600" />;
    if (['ppt', 'pptx'].includes(ext) || type.includes('presentation') || type.includes('powerpoint')) return <Presentation size={20} className="text-orange-500" />;
    if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext) || type.includes('zip') || type.includes('compressed')) return <FileArchive size={20} className="text-amber-600" />;
    if (type.startsWith('audio/')) return <FileAudio size={20} className="text-purple-500" />;
    if (type.startsWith('video/')) return <FileVideo size={20} className="text-pink-500" />;
    if (type.startsWith('image/')) return <ImageIcon size={20} className="text-blue-500" />;
    if (type.includes('text/')) return <FileText size={20} className="text-slate-600" />;
    
    return <FileIcon size={20} className="text-slate-500" />;
  };

  // --- Report Helpers ---
  const generateReportData = () => {
    const dataMap = new Map<string, { total: number, completed: number }>();
    const now = new Date();
    
    tasks.forEach(task => {
      const taskDate = new Date(task.dueDate);
      let key = '';
      
      if (reportFilter === 'daily') {
        // Last 7 days
        if ((now.getTime() - taskDate.getTime()) / (1000 * 3600 * 24) <= 7) {
          key = taskDate.toLocaleDateString('en-US', { weekday: 'short' });
        }
      } else if (reportFilter === 'weekly') {
        // Last 4 weeks
        const weekNum = Math.floor((now.getTime() - taskDate.getTime()) / (1000 * 3600 * 24 * 7));
        if (weekNum < 4) {
          key = `Week ${4 - weekNum}`;
        }
      } else if (reportFilter === 'monthly') {
        // Last 6 months
        const monthDiff = (now.getFullYear() - taskDate.getFullYear()) * 12 + now.getMonth() - taskDate.getMonth();
        if (monthDiff < 6) {
          key = taskDate.toLocaleDateString('en-US', { month: 'short' });
        }
      }
      
      if (key) {
        const current = dataMap.get(key) || { total: 0, completed: 0 };
        dataMap.set(key, { 
          total: current.total + 1, 
          completed: current.completed + (task.completed ? 1 : 0) 
        });
      }
    });

    return Array.from(dataMap.entries()).map(([name, stats]) => ({
      name,
      Completed: stats.completed,
      Pending: stats.total - stats.completed
    })).reverse(); // Show chronological order
  };

  const downloadReport = () => {
    const data = generateReportData();
    let csvContent = "data:text/csv;charset=utf-8,";
    csvContent += "Period,Completed Tasks,Pending Tasks\n";
    data.forEach(row => {
      csvContent += `${row.name},${row.Completed},${row.Pending}\n`;
    });
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `task_report_${reportFilter}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // --- Render Helpers ---

  const NavItem = ({ id, icon: Icon, label }: { id: Tab, icon: any, label: string }) => (
    <button
      onClick={() => { setActiveTab(id); setIsMobileMenuOpen(false); }}
      className={`w-full flex items-center space-x-3 px-4 py-3 rounded-xl transition-colors ${
        activeTab === id 
          ? 'bg-indigo-50 text-indigo-600 font-medium' 
          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
      }`}
    >
      <Icon size={20} className={activeTab === id ? 'text-indigo-600' : 'text-slate-400'} />
      <span>{label}</span>
    </button>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex font-sans text-slate-900">
      
      {/* Mobile Header */}
      <div className="lg:hidden fixed top-0 left-0 right-0 h-16 bg-white border-b border-slate-200 flex items-center justify-between px-4 z-20">
        <div className="flex items-center space-x-2 text-indigo-600">
          <GraduationCap size={24} />
          <span className="font-semibold text-lg">UniStudy Hub</span>
        </div>
        <button onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)} className="p-2 text-slate-600">
          {isMobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {/* Sidebar */}
      <aside className={`
        fixed lg:static inset-y-0 left-0 z-10 w-64 bg-white border-r border-slate-200 transform transition-transform duration-200 ease-in-out
        ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        <div className="h-16 flex items-center px-6 border-b border-slate-100 hidden lg:flex">
          <div className="flex items-center space-x-2 text-indigo-600">
            <GraduationCap size={28} />
            <span className="font-bold text-xl tracking-tight">UniStudy Hub</span>
          </div>
        </div>
        
        <nav className="p-4 space-y-1 mt-16 lg:mt-0 overflow-y-auto max-h-[calc(100vh-5rem)]">
          <NavItem id="dashboard" icon={LayoutDashboard} label="Dashboard" />
          <NavItem id="tasks" icon={CheckSquare} label="Tasks & Assignments" />
          <NavItem id="pomodoro" icon={Clock} label="Pomodoro Timer" />
          <NavItem id="routine" icon={Calendar} label="Routine Manager" />
          <NavItem id="files" icon={Folder} label="File Manager" />
          <NavItem id="syllabus" icon={BookOpen} label="Syllabus Progress" />
          <NavItem id="text-to-pdf" icon={FileText} label="Text to PDF" />
          <NavItem id="handwriting" icon={PenTool} label="Handwritten Notes" />
          <NavItem id="formulas" icon={Sigma} label="Formula Vault" />
          <NavItem id="prev-questions" icon={FileQuestion} label="Previous Questions" />
          <NavItem id="suggestions" icon={Lightbulb} label="Suggestions & Analysis" />
          <NavItem id="ai-tutor" icon={MessageSquare} label="AI Tutor" />
          <NavItem id="game" icon={Gamepad2} label="Take a Break" />
          
          <div className="pt-8 pb-4">
            <div className="text-center font-bold text-sm tracking-wider">
              <span className="text-slate-500">Created by </span>
              <span className="text-red-500">F</span>
              <span className="text-orange-500">A</span>
              <span className="text-amber-500">K</span>
              <span className="text-green-500">H</span>
              <span className="text-emerald-500">R</span>
              <span className="text-teal-500">U</span>
              <span className="text-cyan-500">L</span>
              <span className="text-blue-500"> I</span>
              <span className="text-indigo-500">S</span>
              <span className="text-violet-500">L</span>
              <span className="text-purple-500">A</span>
              <span className="text-fuchsia-500">M</span>
              <span className="text-pink-500"> L</span>
              <span className="text-rose-500">I</span>
              <span className="text-red-600">M</span>
              <span className="text-orange-600">O</span>
              <span className="text-amber-600">N</span>
            </div>
          </div>
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden pt-16 lg:pt-0">
        <div className="flex-1 overflow-y-auto p-4 lg:p-8">
          <div className="max-w-4xl mx-auto h-full">
            
            {/* Dashboard View */}
            {activeTab === 'dashboard' && (
              <div className="space-y-6 animate-in fade-in duration-300">
                <header className="mb-8">
                  <h1 className="text-3xl font-bold text-slate-900">Welcome back, Student! 👋</h1>
                  <p className="text-slate-500 mt-2">Here's an overview of your study progress today.</p>
                </header>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  {/* Stats Cards */}
                  <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="font-medium text-slate-500">Pending Tasks</h3>
                      <div className="p-2 bg-orange-50 rounded-lg text-orange-600"><CheckSquare size={20} /></div>
                    </div>
                    <p className="text-3xl font-bold text-slate-800">{tasks.filter(t => !t.completed).length}</p>
                  </div>
                  
                  <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="font-medium text-slate-500">Completed</h3>
                      <div className="p-2 bg-emerald-50 rounded-lg text-emerald-600"><CheckSquare size={20} /></div>
                    </div>
                    <p className="text-3xl font-bold text-slate-800">{tasks.filter(t => t.completed).length}</p>
                  </div>

                  <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 cursor-pointer hover:border-indigo-200 transition-colors" onClick={() => setActiveTab('pomodoro')}>
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="font-medium text-slate-500">Focus Mode</h3>
                      <div className="p-2 bg-indigo-50 rounded-lg text-indigo-600"><Clock size={20} /></div>
                    </div>
                    <p className="text-sm font-medium text-indigo-600 flex items-center">
                      Start a 25m session <Play size={16} className="ml-1" />
                    </p>
                  </div>

                  <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 cursor-pointer hover:border-indigo-200 transition-colors" onClick={() => setActiveTab('files')}>
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="font-medium text-slate-500">Study Materials</h3>
                      <div className="p-2 bg-blue-50 rounded-lg text-blue-600"><Folder size={20} /></div>
                    </div>
                    <p className="text-3xl font-bold text-slate-800">{files.length}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
                  {/* Quick Tasks */}
                  <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
                    <div className="flex items-center justify-between mb-6">
                      <h2 className="text-lg font-semibold text-slate-800">Recent Tasks</h2>
                      <button onClick={() => setActiveTab('tasks')} className="text-sm text-indigo-600 hover:underline">View all</button>
                    </div>
                    <div className="space-y-3">
                      {tasks.slice(0, 4).length === 0 ? (
                        <p className="text-slate-400 text-sm text-center py-4">No tasks yet. Add some assignments!</p>
                      ) : (
                        tasks.slice(0, 4).map(task => (
                          <div key={task.id} className="flex items-center space-x-3 p-3 rounded-lg bg-slate-50 border border-slate-100">
                            <button onClick={() => toggleTask(task.id)} className={`flex-shrink-0 w-5 h-5 rounded border flex items-center justify-center transition-colors ${task.completed ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-300 text-transparent'}`}>
                              <CheckSquare size={14} />
                            </button>
                            <span className={`text-sm flex-1 truncate ${task.completed ? 'text-slate-400 line-through' : 'text-slate-700'}`}>
                              {task.text}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Quick AI Prompt */}
                  <div className="bg-gradient-to-br from-indigo-600 to-violet-700 rounded-2xl shadow-sm p-6 text-white flex flex-col justify-between">
                    <div>
                      <div className="flex items-center space-x-2 mb-4 opacity-90">
                        <MessageSquare size={20} />
                        <h2 className="text-lg font-semibold">Ask AI Tutor</h2>
                      </div>
                      <p className="text-indigo-100 text-sm mb-6 leading-relaxed">
                        Stuck on a complex topic? Need to summarize a long PDF? Ask your AI tutor for instant help.
                      </p>
                    </div>
                    <button 
                      onClick={() => setActiveTab('ai-tutor')}
                      className="w-full py-3 bg-white text-indigo-600 rounded-xl font-medium shadow-sm hover:bg-indigo-50 transition-colors flex items-center justify-center space-x-2"
                    >
                      <span>Start Chatting</span>
                      <Send size={16} />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Tasks View */}
            {activeTab === 'tasks' && (
              <div className="h-full flex flex-col animate-in fade-in duration-300">
                <header className="mb-6 flex justify-between items-end">
                  <div>
                    <h1 className="text-2xl font-bold text-slate-900">Tasks & Assignments</h1>
                    <p className="text-slate-500 text-sm mt-1">Keep track of your coursework and deadlines.</p>
                  </div>
                  <div className="flex bg-slate-100 p-1 rounded-lg">
                    <button 
                      onClick={() => setTaskViewMode('list')}
                      className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${taskViewMode === 'list' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                    >
                      List View
                    </button>
                    <button 
                      onClick={() => setTaskViewMode('report')}
                      className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${taskViewMode === 'report' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                    >
                      Report
                    </button>
                  </div>
                </header>

                {taskViewMode === 'list' ? (
                  <>
                    {/* Progress Bar */}
                    {tasks.length > 0 && (
                      <div className="mb-6 bg-white p-4 rounded-2xl shadow-sm border border-slate-100">
                        <div className="flex justify-between items-center mb-2">
                          <span className="text-sm font-medium text-slate-700">Completion Progress</span>
                          <span className="text-sm font-bold text-indigo-600">
                            {Math.round((tasks.filter(t => t.completed).length / tasks.length) * 100)}%
                          </span>
                        </div>
                        <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                          <div 
                            className="bg-indigo-600 h-full rounded-full transition-all duration-500 ease-out" 
                            style={{ width: `${(tasks.filter(t => t.completed).length / tasks.length) * 100}%` }}
                          ></div>
                        </div>
                        <div className="flex justify-between items-center mt-2">
                          <p className="text-xs text-slate-500">
                            {tasks.filter(t => t.completed).length} of {tasks.length} tasks completed
                          </p>
                          {tasks.filter(t => t.completed).length > 0 && (
                            <button
                              onClick={clearCompletedTasks}
                              className="text-xs text-red-500 hover:text-red-700 hover:underline transition-colors"
                            >
                              Clear completed
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    <form onSubmit={addTask} className="mb-6 flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-2">
                      <input
                        type="text"
                        value={newTaskText}
                        onChange={(e) => setNewTaskText(e.target.value)}
                        placeholder="Add a new assignment or task..."
                        className="flex-1 px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent shadow-sm"
                      />
                      <input
                        type="text"
                        value={newTaskTag}
                        onChange={(e) => setNewTaskTag(e.target.value)}
                        placeholder="Tag (e.g. Math, Project)"
                        className="w-full sm:w-40 px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent shadow-sm"
                      />
                      <input
                        type="date"
                        value={newTaskDate}
                        onChange={(e) => setNewTaskDate(e.target.value)}
                        className="px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent shadow-sm text-slate-600"
                      />
                      <button 
                        type="submit"
                        disabled={!newTaskText.trim()}
                        className="px-6 py-3 bg-indigo-600 text-white rounded-xl font-medium shadow-sm hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center space-x-2"
                      >
                        <Plus size={20} />
                        <span className="hidden sm:inline">Add</span>
                      </button>
                    </form>

                    <div className="flex-1 overflow-y-auto bg-white rounded-2xl shadow-sm border border-slate-100 p-2">
                      {tasks.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-slate-400 p-8 text-center">
                          <BookOpen size={48} className="mb-4 opacity-20" />
                          <p>Your task list is empty.</p>
                          <p className="text-sm">Add your first assignment above!</p>
                        </div>
                      ) : (
                        <ul className="divide-y divide-slate-100">
                          {tasks.sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()).map(task => (
                            <li key={task.id} className="group flex items-center justify-between p-4 hover:bg-slate-50 rounded-xl transition-colors">
                              <div className="flex items-center space-x-4 flex-1">
                                <button 
                                  onClick={() => toggleTask(task.id)}
                                  className={`flex-shrink-0 w-6 h-6 rounded-md border-2 flex items-center justify-center transition-colors ${
                                    task.completed 
                                      ? 'bg-emerald-500 border-emerald-500 text-white' 
                                      : 'border-slate-300 text-transparent hover:border-indigo-400'
                                  }`}
                                >
                                  <CheckSquare size={16} />
                                </button>
                                <div className="flex flex-col">
                                  <span className={`text-base transition-all ${task.completed ? 'text-slate-400 line-through' : 'text-slate-700'}`}>
                                    {task.text}
                                  </span>
                                  <div className="flex items-center space-x-3 mt-1">
                                    <span className={`text-xs flex items-center ${
                                      task.completed ? 'text-slate-400' : 
                                      new Date(task.dueDate) < new Date() ? 'text-red-500 font-medium' : 'text-slate-500'
                                    }`}>
                                      <Calendar size={12} className="mr-1" />
                                      {new Date(task.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                                    </span>
                                    {task.tag && (
                                      <span className="text-xs flex items-center bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded-full font-medium">
                                        <Tag size={10} className="mr-1" />
                                        {task.tag}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <button 
                                onClick={() => deleteTask(task.id)}
                                className="text-slate-300 hover:text-red-500 p-2 rounded-lg hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-all focus:opacity-100"
                                aria-label="Delete task"
                              >
                                <Trash2 size={18} />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="flex-1 flex flex-col bg-white rounded-2xl shadow-sm border border-slate-100 p-6 overflow-y-auto">
                    <div className="flex justify-between items-center mb-8">
                      <div className="flex space-x-2">
                        {['daily', 'weekly', 'monthly'].map((filter) => (
                          <button
                            key={filter}
                            onClick={() => setReportFilter(filter as any)}
                            className={`px-4 py-2 rounded-lg text-sm font-medium capitalize transition-colors ${
                              reportFilter === filter ? 'bg-indigo-50 text-indigo-600 border border-indigo-200' : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {filter}
                          </button>
                        ))}
                      </div>
                      <button 
                        onClick={downloadReport}
                        className="px-4 py-2 bg-emerald-50 text-emerald-600 border border-emerald-200 rounded-lg text-sm font-medium hover:bg-emerald-100 transition-colors flex items-center space-x-2"
                      >
                        <Download size={16} />
                        <span>Export CSV</span>
                      </button>
                    </div>

                    <div className="h-80 w-full mb-8">
                      {generateReportData().length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={generateReportData()} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} dy={10} />
                            <YAxis axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} />
                            <Tooltip 
                              cursor={{ fill: '#f1f5f9' }}
                              contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                            />
                            <Bar dataKey="Completed" stackId="a" fill="#10b981" radius={[0, 0, 4, 4]} />
                            <Bar dataKey="Pending" stackId="a" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="h-full flex flex-col items-center justify-center text-slate-400">
                          <BarChart2 size={48} className="mb-4 opacity-20" />
                          <p>No data available for this period.</p>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-100">
                        <p className="text-emerald-600 text-sm font-medium mb-1">Total Completed</p>
                        <p className="text-3xl font-bold text-emerald-700">
                          {generateReportData().reduce((acc, curr) => acc + curr.Completed, 0)}
                        </p>
                      </div>
                      <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                        <p className="text-slate-600 text-sm font-medium mb-1">Total Pending</p>
                        <p className="text-3xl font-bold text-slate-700">
                          {generateReportData().reduce((acc, curr) => acc + curr.Pending, 0)}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Pomodoro View */}
            {activeTab === 'pomodoro' && (
              <div className="h-full flex flex-col items-center justify-center animate-in fade-in duration-300">
                <div className="bg-white p-8 md:p-12 rounded-3xl shadow-sm border border-slate-100 w-full max-w-md text-center relative">
                  <button 
                    onClick={() => setShowPomodoroSettings(!showPomodoroSettings)}
                    className="absolute top-6 right-6 p-2 text-slate-400 hover:text-indigo-600 hover:bg-slate-50 rounded-full transition-colors"
                    aria-label="Settings"
                  >
                    <Settings size={20} />
                  </button>

                  <div className="inline-flex items-center space-x-2 px-4 py-2 rounded-full bg-slate-100 text-slate-600 font-medium text-sm mb-8">
                    <Clock size={16} />
                    <span>{isWork ? 'Focus Session' : 'Break Time'}</span>
                  </div>
                  
                  <div className="text-7xl md:text-8xl font-mono font-light text-slate-800 tracking-tight mb-12">
                    {formatTime(timeLeft)}
                  </div>

                  {showPomodoroSettings ? (
                    <div className="mb-8 p-6 bg-slate-50 rounded-2xl border border-slate-100 text-left animate-in fade-in slide-in-from-top-4">
                      <h3 className="font-bold text-slate-800 mb-4 flex items-center">
                        <Settings size={16} className="mr-2" /> Timer Settings
                      </h3>
                      <div className="space-y-4">
                        <div>
                          <label className="block text-sm font-medium text-slate-600 mb-1">Work Duration (minutes)</label>
                          <input 
                            type="number" 
                            min="1" 
                            max="120" 
                            value={workDuration}
                            onChange={(e) => {
                              const val = parseInt(e.target.value) || 25;
                              setWorkDuration(val);
                              if (isWork && !isActive) setTimeLeft(val * 60);
                            }}
                            className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-slate-600 mb-1">Break Duration (minutes)</label>
                          <input 
                            type="number" 
                            min="1" 
                            max="60" 
                            value={breakDuration}
                            onChange={(e) => {
                              const val = parseInt(e.target.value) || 5;
                              setBreakDuration(val);
                              if (!isWork && !isActive) setTimeLeft(val * 60);
                            }}
                            className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
                          />
                        </div>
                      </div>
                      <button 
                        onClick={() => setShowPomodoroSettings(false)}
                        className="mt-4 w-full py-2 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 transition-colors"
                      >
                        Done
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center space-x-4">
                      <button 
                        onClick={toggleTimer}
                        className={`w-16 h-16 rounded-full flex items-center justify-center text-white shadow-lg transition-transform hover:scale-105 active:scale-95 ${
                          isActive ? 'bg-orange-500 hover:bg-orange-600' : 'bg-indigo-600 hover:bg-indigo-700'
                        }`}
                      >
                        {isActive ? <Pause size={28} /> : <Play size={28} className="ml-1" />}
                      </button>
                      
                      <button 
                        onClick={resetTimer}
                        className="w-16 h-16 rounded-full flex items-center justify-center bg-slate-100 text-slate-600 hover:bg-slate-200 transition-colors"
                        aria-label="Reset timer"
                      >
                        <RotateCcw size={24} />
                      </button>
                    </div>
                  )}
                  
                  <p className="text-slate-400 text-sm mt-8">
                    {isWork ? 'Stay focused on your task.' : 'Relax and stretch a bit!'}
                  </p>
                </div>
              </div>
            )}

            {/* File Manager View */}
            {activeTab === 'files' && (
              <div className="h-full flex flex-col animate-in fade-in duration-300 relative">
                <header className="mb-6">
                  <div className="flex items-center space-x-3 mb-1">
                    {currentFolderId && (
                      <button onClick={navigateUp} className="p-2 hover:bg-slate-200 rounded-lg transition-colors text-slate-600">
                        <ArrowLeft size={20} />
                      </button>
                    )}
                    <h1 className="text-2xl font-bold text-slate-900">
                      {currentFolderId ? getCurrentFolderName() : 'File Manager'}
                    </h1>
                  </div>
                  <p className="text-slate-500 text-sm">Upload and organize your study materials, notes, and PDFs.</p>
                </header>

                {/* Actions & Upload Zone */}
                <div className="flex flex-col sm:flex-row gap-4 mb-6">
                  <div 
                    className={`flex-1 border-2 border-dashed rounded-2xl p-6 text-center transition-colors flex flex-col items-center justify-center ${
                      isDragging ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                  >
                    <input 
                      type="file" 
                      multiple 
                      className="hidden" 
                      ref={fileInputRef}
                      onChange={(e) => handleFileUpload(e.target.files)}
                    />
                    <div className="flex items-center justify-center space-x-4">
                      <div className="w-12 h-12 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center">
                        <UploadCloud size={24} />
                      </div>
                      <div className="text-left">
                        <h3 className="text-sm font-medium text-slate-800">Drag & drop files</h3>
                        <p className="text-slate-500 text-xs mb-2">or click to browse</p>
                        <button 
                          onClick={() => fileInputRef.current?.click()}
                          className="px-4 py-1.5 bg-white border border-slate-200 text-slate-700 rounded-lg text-sm font-medium shadow-sm hover:bg-slate-50 transition-colors"
                        >
                          Browse Files
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="sm:w-64 border border-slate-200 bg-white rounded-2xl p-4 flex flex-col justify-center space-y-3">
                    {!isCreatingFolder && !isAddingLink && (
                      <>
                        <button 
                          onClick={() => setIsCreatingFolder(true)}
                          className="w-full py-2.5 bg-indigo-50 text-indigo-600 rounded-xl font-medium hover:bg-indigo-100 transition-colors flex items-center justify-center space-x-2"
                        >
                          <FolderPlus size={18} />
                          <span>New Folder</span>
                        </button>
                        <button 
                          onClick={() => setIsAddingLink(true)}
                          className="w-full py-2.5 bg-rose-50 text-rose-600 rounded-xl font-medium hover:bg-rose-100 transition-colors flex items-center justify-center space-x-2"
                        >
                          <Youtube size={18} />
                          <span>Save Video Link</span>
                        </button>
                      </>
                    )}
                    
                    {isCreatingFolder && (
                      <form onSubmit={createFolder} className="flex flex-col space-y-2">
                        <input
                          type="text"
                          autoFocus
                          value={newFolderName}
                          onChange={(e) => setNewFolderName(e.target.value)}
                          placeholder="Folder name"
                          className="px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                        />
                        <div className="flex space-x-2">
                          <button type="submit" disabled={!newFolderName.trim()} className="flex-1 bg-indigo-600 text-white py-1.5 rounded-lg text-sm font-medium disabled:opacity-50">Create</button>
                          <button type="button" onClick={() => setIsCreatingFolder(false)} className="flex-1 bg-slate-100 text-slate-600 py-1.5 rounded-lg text-sm font-medium">Cancel</button>
                        </div>
                      </form>
                    )}

                    {isAddingLink && (
                      <form onSubmit={addLink} className="flex flex-col space-y-2">
                        <input
                          type="text"
                          autoFocus
                          value={newLinkName}
                          onChange={(e) => setNewLinkName(e.target.value)}
                          placeholder="Video title"
                          className="px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-rose-500 text-sm"
                        />
                        <input
                          type="url"
                          value={newLinkUrl}
                          onChange={(e) => setNewLinkUrl(e.target.value)}
                          placeholder="https://youtube.com/..."
                          className="px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-rose-500 text-sm"
                        />
                        <div className="flex space-x-2">
                          <button type="submit" disabled={!newLinkName.trim() || !newLinkUrl.trim()} className="flex-1 bg-rose-600 text-white py-1.5 rounded-lg text-sm font-medium disabled:opacity-50">Save</button>
                          <button type="button" onClick={() => setIsAddingLink(false)} className="flex-1 bg-slate-100 text-slate-600 py-1.5 rounded-lg text-sm font-medium">Cancel</button>
                        </div>
                      </form>
                    )}
                  </div>
                </div>

                {/* Uploading Files Progress */}
                {uploadingFiles.length > 0 && (
                  <div className="mb-6 space-y-3">
                    {uploadingFiles.map(file => (
                      <div key={file.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                        <div className="flex justify-between items-center mb-2">
                          <div className="flex items-center space-x-3 overflow-hidden">
                            <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center">
                              {getFileIcon(file.type, file.name)}
                            </div>
                            <span className="text-sm font-medium text-slate-800 truncate">{file.name}</span>
                          </div>
                          <span className="text-xs font-medium text-indigo-600">{Math.round(file.progress)}%</span>
                        </div>
                        <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                          <div className="bg-indigo-600 h-full rounded-full transition-all duration-300 ease-out" style={{ width: `${file.progress}%` }}></div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* File List */}
                <div className="flex-1 overflow-y-auto bg-white rounded-2xl shadow-sm border border-slate-100 p-2">
                  {currentFiles.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-slate-400 p-8 text-center">
                      <Folder size={48} className="mb-4 opacity-20" />
                      <p>This folder is empty.</p>
                      <p className="text-sm">Upload files or create a new folder.</p>
                    </div>
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {currentFiles.map(file => (
                        <li 
                          key={file.id} 
                          className="group flex items-center justify-between p-3 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer" 
                          onClick={() => {
                            if (file.isFolder) {
                              setCurrentFolderId(file.id);
                            } else if (file.type.includes('pdf') || file.name.toLowerCase().endsWith('.pdf')) {
                              setViewingPdf(file);
                            }
                          }}
                        >
                          <div className="flex items-center space-x-4 flex-1 overflow-hidden">
                            <div className={`flex-shrink-0 w-10 h-10 rounded-lg flex items-center justify-center ${file.isFolder ? 'bg-blue-50 text-blue-500' : 'bg-slate-100'}`}>
                              {file.isFolder ? <Folder size={20} className="fill-blue-100" /> : getFileIcon(file.type, file.name)}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-slate-800 truncate">{file.name}</p>
                              {!file.isFolder && file.type !== 'video-link' && <p className="text-xs text-slate-500">{formatFileSize(file.size)} • {new Date(file.createdAt).toLocaleDateString()}</p>}
                              {!file.isFolder && file.type === 'video-link' && <p className="text-xs text-slate-500">Link • {new Date(file.createdAt).toLocaleDateString()}</p>}
                              {file.isFolder && <p className="text-xs text-slate-500">{files.filter(f => f.parentId === file.id).length} items</p>}
                            </div>
                          </div>
                          <div className="flex items-center space-x-2 opacity-0 group-hover:opacity-100 transition-opacity" onClick={e => e.stopPropagation()}>
                            {!file.isFolder && (file.type.includes('pdf') || file.name.toLowerCase().endsWith('.pdf')) && (
                              <button 
                                onClick={() => setViewingPdf(file)}
                                className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                                title="View PDF"
                              >
                                <Eye size={18} />
                              </button>
                            )}
                            {!file.isFolder && file.type === 'video-link' && (
                              <a 
                                href={file.url} 
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                title="Open Link"
                              >
                                <ExternalLink size={18} />
                              </a>
                            )}
                            {!file.isFolder && file.type !== 'video-link' && (
                              <a 
                                href={file.url} 
                                download={file.name}
                                className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                                title="Download file"
                              >
                                <Download size={18} />
                              </a>
                            )}
                            <button 
                              onClick={() => deleteFile(file.id)}
                              className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              title="Delete"
                            >
                              <Trash2 size={18} />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* PDF Viewer Modal */}
                {viewingPdf && (
                  <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4 md:p-8">
                    <div className="bg-white w-full max-w-5xl h-full rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
                      <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
                        <div className="flex items-center space-x-3">
                          <div className="p-2 bg-red-100 text-red-600 rounded-lg">
                            <FileText size={20} />
                          </div>
                          <h3 className="font-semibold text-slate-800 truncate max-w-md">{viewingPdf.name}</h3>
                        </div>
                        <div className="flex items-center space-x-2">
                          <a 
                            href={viewingPdf.url} 
                            download={viewingPdf.name}
                            className="p-2 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors flex items-center space-x-1"
                          >
                            <Download size={18} />
                            <span className="text-sm font-medium hidden sm:inline">Download</span>
                          </a>
                          <button 
                            onClick={() => setViewingPdf(null)}
                            className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          >
                            <X size={24} />
                          </button>
                        </div>
                      </div>
                      <div className="flex-1 bg-slate-100 relative">
                        <iframe 
                          src={viewingPdf.url} 
                          className="absolute inset-0 w-full h-full border-0"
                          title="PDF Viewer"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Routine Manager View */}
            {activeTab === 'routine' && (
              <div className="h-full flex flex-col animate-in fade-in duration-300">
                <header className="mb-6 flex justify-between items-end">
                  <div>
                    <h1 className="text-2xl font-bold text-slate-900">Routine Manager</h1>
                    <p className="text-slate-500 text-sm mt-1">Manage your weekly classes and study schedule.</p>
                  </div>
                  <div className="flex space-x-2">
                    <button 
                      onClick={() => downloadRoutinePdf()}
                      className="px-4 py-2 bg-slate-100 text-slate-700 rounded-xl font-medium shadow-sm hover:bg-slate-200 transition-colors flex items-center space-x-2"
                    >
                      <Download size={18} />
                      <span className="hidden sm:inline">Download All</span>
                    </button>
                    <button 
                      onClick={() => setIsAddingRoutine(true)}
                      className="px-4 py-2 bg-indigo-600 text-white rounded-xl font-medium shadow-sm hover:bg-indigo-700 transition-colors flex items-center space-x-2"
                    >
                      <Plus size={18} />
                      <span className="hidden sm:inline">Add Routine</span>
                    </button>
                  </div>
                </header>

                {/* Live Countdown Section */}
                {(() => {
                  const today = currentTime.getDay();
                  const nowStr = `${currentTime.getHours().toString().padStart(2, '0')}:${currentTime.getMinutes().toString().padStart(2, '0')}`;
                  
                  const todaysRoutines = routines.filter(r => r.dayOfWeek === today).sort((a, b) => a.startTime.localeCompare(b.startTime));
                  
                  const currentRoutine = todaysRoutines.find(r => r.startTime <= nowStr && r.endTime > nowStr);
                  const nextRoutine = todaysRoutines.find(r => r.startTime > nowStr);

                  const parseTime = (timeStr: string) => {
                    const [h, m] = timeStr.split(':').map(Number);
                    const d = new Date(currentTime);
                    d.setHours(h, m, 0, 0);
                    return d;
                  };

                  if (currentRoutine) {
                    const end = parseTime(currentRoutine.endTime);
                    const diff = end.getTime() - currentTime.getTime();
                    const m = Math.floor(diff / 60000);
                    const s = Math.floor((diff % 60000) / 1000);
                    
                    return (
                      <div className="mb-6 bg-gradient-to-r from-indigo-600 to-violet-600 rounded-2xl p-6 text-white shadow-md flex flex-col sm:flex-row items-center justify-between">
                        <div className="flex items-center space-x-4 mb-4 sm:mb-0">
                          <div className="w-12 h-12 bg-white/20 rounded-full flex items-center justify-center animate-pulse">
                            <Bell size={24} className="text-white" />
                          </div>
                          <div>
                            <p className="text-indigo-100 text-sm font-medium uppercase tracking-wider">Happening Now</p>
                            <h3 className="text-xl font-bold">{currentRoutine.title}</h3>
                            <p className="text-indigo-200 text-sm">{currentRoutine.startTime} - {currentRoutine.endTime}</p>
                          </div>
                        </div>
                        <div className="text-center bg-black/20 px-6 py-3 rounded-xl backdrop-blur-sm">
                          <p className="text-xs text-indigo-200 uppercase tracking-wider mb-1">Ends in</p>
                          <div className="text-3xl font-mono font-bold tracking-tight">
                            {m.toString().padStart(2, '0')}:{s.toString().padStart(2, '0')}
                          </div>
                        </div>
                      </div>
                    );
                  } else if (todaysRoutines.some(r => r.endTime > nowStr)) {
                    // Show all remaining routines for today
                    const remainingRoutines = todaysRoutines.filter(r => r.endTime > nowStr);
                    
                    return (
                      <div className="mb-6 bg-white border border-indigo-100 rounded-2xl p-6 shadow-sm">
                        <div className="flex items-center space-x-3 mb-4">
                          <div className="w-10 h-10 bg-indigo-50 rounded-full flex items-center justify-center">
                            <Calendar size={20} className="text-indigo-600" />
                          </div>
                          <div>
                            <p className="text-slate-500 text-sm font-medium uppercase tracking-wider">Up Next: Today</p>
                            <h3 className="text-lg font-bold text-slate-800">{remainingRoutines.length} events remaining</h3>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                          {remainingRoutines.map(r => (
                            <div key={r.id} className="bg-slate-50 border border-slate-100 rounded-xl p-3 flex items-center space-x-3">
                              <div className={`w-1 h-8 rounded-full ${r.type === 'class' ? 'bg-blue-500' : r.type === 'study' ? 'bg-emerald-500' : 'bg-amber-500'}`}></div>
                              <div>
                                <p className="font-medium text-slate-800 text-sm">{r.title}</p>
                                <p className="text-xs text-slate-500">{r.startTime} - {r.endTime}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  } else {
                    let nextDayRoutines: RoutineItem[] = [];
                    let nextDayName = '';
                    let daysAhead = 1;
                    
                    for (let i = 1; i <= 7; i++) {
                      const checkDay = (today + i) % 7;
                      const routinesForCheckDay = routines.filter(r => r.dayOfWeek === checkDay).sort((a, b) => a.startTime.localeCompare(b.startTime));
                      if (routinesForCheckDay.length > 0) {
                        nextDayRoutines = routinesForCheckDay;
                        nextDayName = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][checkDay];
                        daysAhead = i;
                        break;
                      }
                    }

                    if (nextDayRoutines.length > 0) {
                      return (
                        <div className="mb-6 bg-white border border-indigo-100 rounded-2xl p-6 shadow-sm">
                          <div className="flex items-center space-x-3 mb-4">
                            <div className="w-10 h-10 bg-indigo-50 rounded-full flex items-center justify-center">
                              <Calendar size={20} className="text-indigo-600" />
                            </div>
                            <div>
                              <p className="text-slate-500 text-sm font-medium uppercase tracking-wider">Up Next: {daysAhead === 1 ? 'Tomorrow' : nextDayName}</p>
                              <h3 className="text-lg font-bold text-slate-800">{nextDayRoutines.length} events scheduled</h3>
                            </div>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {nextDayRoutines.map(r => (
                              <div key={r.id} className="bg-slate-50 border border-slate-100 rounded-xl p-3 flex items-center space-x-3">
                                <div className={`w-1 h-8 rounded-full ${r.type === 'class' ? 'bg-blue-500' : r.type === 'study' ? 'bg-emerald-500' : 'bg-amber-500'}`}></div>
                                <div>
                                  <p className="font-medium text-slate-800 text-sm">{r.title}</p>
                                  <p className="text-xs text-slate-500">{r.startTime} - {r.endTime}</p>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    }
                  }
                  return null;
                })()}

                {/* Add Routine Modal */}
                {isAddingRoutine && (
                  <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
                    <div className="bg-white w-full max-w-md rounded-2xl shadow-xl p-6 animate-in zoom-in-95 duration-200">
                      <div className="flex justify-between items-center mb-4">
                        <h3 className="text-lg font-bold text-slate-900">Add Routine</h3>
                        <button onClick={() => setIsAddingRoutine(false)} className="text-slate-400 hover:text-slate-600"><X size={20} /></button>
                      </div>
                      <form onSubmit={addRoutine} className="space-y-4">
                        <div>
                          <label className="block text-sm font-medium text-slate-700 mb-1">Title</label>
                          <input type="text" required value={newRoutine.title || ''} onChange={e => setNewRoutine({...newRoutine, title: e.target.value})} className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500" placeholder="e.g. Data Structures Class" />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Day</label>
                            <select value={newRoutine.dayOfWeek} onChange={e => setNewRoutine({...newRoutine, dayOfWeek: parseInt(e.target.value)})} className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500">
                              {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((day, i) => <option key={i} value={i}>{day}</option>)}
                            </select>
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Type</label>
                            <select value={newRoutine.type} onChange={e => setNewRoutine({...newRoutine, type: e.target.value as any})} className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500">
                              <option value="class">Class</option>
                              <option value="study">Study</option>
                              <option value="break">Break</option>
                            </select>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Start Time</label>
                            <input type="time" required value={newRoutine.startTime || ''} onChange={e => setNewRoutine({...newRoutine, startTime: e.target.value})} className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500" />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">End Time</label>
                            <input type="time" required value={newRoutine.endTime || ''} onChange={e => setNewRoutine({...newRoutine, endTime: e.target.value})} className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500" />
                          </div>
                        </div>
                        <button type="submit" className="w-full py-2.5 bg-indigo-600 text-white rounded-xl font-medium hover:bg-indigo-700 transition-colors mt-2">Save Routine</button>
                      </form>
                    </div>
                  </div>
                )}

                {/* Weekly Schedule Timeline */}
                <div className="flex-1 overflow-x-auto bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
                  {routines.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-slate-400 py-12 text-center">
                      <Calendar size={48} className="mb-4 opacity-20" />
                      <p>Your routine is empty.</p>
                      <p className="text-sm mt-1">Add your classes and study sessions to track them.</p>
                    </div>
                  ) : (
                    <div className="flex gap-6 min-w-max pb-4 h-full">
                      {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((dayName, dayIdx) => {
                        const dayRoutines = routines.filter(r => r.dayOfWeek === dayIdx).sort((a, b) => a.startTime.localeCompare(b.startTime));
                        const isToday = currentTime.getDay() === dayIdx;
                        
                        return (
                          <div 
                            key={dayIdx} 
                            className={`w-72 flex flex-col rounded-2xl border transition-colors ${
                              isToday 
                                ? 'bg-indigo-50/30 border-indigo-200 shadow-sm' 
                                : 'bg-slate-50/50 border-slate-100'
                            }`}
                          >
                            <div className={`p-4 border-b rounded-t-2xl flex items-center justify-between ${
                              isToday ? 'bg-indigo-100/50 border-indigo-200' : 'bg-slate-100/50 border-slate-200'
                            }`}>
                              <div className="flex items-center space-x-2">
                                <h3 className={`font-bold tracking-wide ${isToday ? 'text-indigo-800' : 'text-slate-600'}`}>
                                  {dayName}
                                </h3>
                                {isToday && (
                                  <span className="px-2.5 py-1 bg-indigo-600 text-white rounded-full text-[10px] font-bold tracking-wider uppercase shadow-sm">
                                    Today
                                  </span>
                                )}
                              </div>
                              {dayRoutines.length > 0 && (
                                <button 
                                  onClick={() => downloadRoutinePdf(dayIdx)}
                                  className={`p-1.5 rounded-lg transition-colors ${isToday ? 'text-indigo-600 hover:bg-indigo-200/50' : 'text-slate-400 hover:bg-slate-200 hover:text-slate-600'}`}
                                  title={`Download ${dayName} Routine`}
                                >
                                  <Download size={16} />
                                </button>
                              )}
                            </div>
                            
                            <div className="p-4 flex-1 overflow-y-auto">
                              {dayRoutines.length === 0 ? (
                                <div className="h-full flex items-center justify-center text-slate-400 text-sm italic">
                                  No events
                                </div>
                              ) : (
                                <div className="space-y-4 relative before:absolute before:inset-0 before:ml-2 before:-translate-x-px before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-slate-200 before:to-transparent">
                                  {dayRoutines.map((routine, idx) => {
                                    const typeColors = {
                                      class: 'bg-blue-500 shadow-blue-500/20',
                                      study: 'bg-emerald-500 shadow-emerald-500/20',
                                      break: 'bg-amber-500 shadow-amber-500/20'
                                    };
                                    const typeBg = {
                                      class: 'bg-blue-50 border-blue-100',
                                      study: 'bg-emerald-50 border-emerald-100',
                                      break: 'bg-amber-50 border-amber-100'
                                    };
                                    const typeText = {
                                      class: 'text-blue-700',
                                      study: 'text-emerald-700',
                                      break: 'text-amber-700'
                                    };
                                    
                                    return (
                                      <div key={routine.id} className="relative flex items-center justify-normal group is-active">
                                        {/* Timeline Dot */}
                                        <div className={`flex items-center justify-center w-4 h-4 rounded-full border-2 border-white shadow shrink-0 absolute left-2 -translate-x-1/2 ${typeColors[routine.type]}`}></div>
                                        
                                        {/* Card */}
                                        <div className={`ml-8 w-[calc(100%-2rem)] p-3 rounded-xl border shadow-sm transition-all hover:shadow-md relative ${typeBg[routine.type]}`}>
                                          <div className="flex justify-between items-start mb-1">
                                            <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-white/60 ${typeText[routine.type]}`}>
                                              {routine.type}
                                            </span>
                                            <button 
                                              onClick={() => deleteRoutine(routine.id)}
                                              className="text-slate-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity p-1 -mr-1 -mt-1 rounded hover:bg-white/50"
                                            >
                                              <Trash2 size={14} />
                                            </button>
                                          </div>
                                          <h4 className="font-bold text-slate-800 text-sm leading-tight mb-1.5">{routine.title}</h4>
                                          <div className="flex items-center text-xs font-medium text-slate-600 bg-white/50 w-fit px-2 py-1 rounded-md">
                                            <Clock size={12} className="mr-1.5 opacity-70" />
                                            {routine.startTime} - {routine.endTime}
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Previous Questions View */}
            {activeTab === 'prev-questions' && (
              <div className="h-full flex flex-col animate-in fade-in duration-300">
                <header className="mb-6">
                  <div className="flex items-center space-x-3 mb-1">
                    {currentPqFolderId && (
                      <button onClick={navigatePqUp} className="p-2 hover:bg-slate-200 rounded-lg transition-colors text-slate-600">
                        <ArrowLeft size={20} />
                      </button>
                    )}
                    <h1 className="text-2xl font-bold text-slate-900">
                      {getCurrentPqFolderName()}
                    </h1>
                  </div>
                  <p className="text-slate-500 text-sm mt-1">Upload and organize previous year question papers by subject.</p>
                </header>

                <div className="mb-6 bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">Upload Question Paper</h3>
                    <div className="flex space-x-2">
                      <button 
                        onClick={analyzePqFolder}
                        disabled={isAnalyzingPqFolder}
                        className="px-3 py-1.5 bg-indigo-50 text-indigo-700 rounded-lg text-sm font-medium hover:bg-indigo-100 transition-colors flex items-center space-x-1 disabled:opacity-50"
                      >
                        {isAnalyzingPqFolder ? (
                          <div className="w-4 h-4 border-2 border-indigo-700 border-t-transparent rounded-full animate-spin"></div>
                        ) : (
                          <Lightbulb size={16} />
                        )}
                        <span>Analyze Folder</span>
                      </button>
                      <button 
                        onClick={() => setIsCreatingPqFolder(true)}
                        className="px-3 py-1.5 bg-slate-100 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-200 transition-colors flex items-center space-x-1"
                      >
                        <FolderPlus size={16} />
                        <span>New Folder</span>
                      </button>
                    </div>
                  </div>
                  
                  {isCreatingPqFolder && (
                    <form onSubmit={createPqFolder} className="mb-4 flex space-x-2">
                      <input
                        type="text"
                        autoFocus
                        value={newPqFolderName}
                        onChange={e => setNewPqFolderName(e.target.value)}
                        placeholder="Folder Name"
                        className="flex-1 px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500"
                      />
                      <button type="submit" className="px-4 py-2 bg-indigo-600 text-white rounded-lg font-medium">Create</button>
                      <button type="button" onClick={() => setIsCreatingPqFolder(false)} className="px-4 py-2 bg-slate-100 text-slate-600 rounded-lg font-medium">Cancel</button>
                    </form>
                  )}

                  <div className="flex flex-col sm:flex-row gap-4">
                    <input
                      type="text"
                      value={pqSubject}
                      onChange={e => setPqSubject(e.target.value)}
                      placeholder="Subject (e.g., Physics 101)"
                      className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <input
                      type="text"
                      value={pqYear}
                      onChange={e => setPqYear(e.target.value)}
                      placeholder="Year (e.g., 2023)"
                      className="w-full sm:w-32 px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <input 
                      type="file" 
                      className="hidden" 
                      ref={pqFileRef}
                      onChange={handlePrevQUpload}
                      accept="image/*,application/pdf"
                    />
                    <button 
                      onClick={() => pqFileRef.current?.click()}
                      className="px-6 py-2.5 bg-indigo-600 text-white rounded-xl font-medium shadow-sm hover:bg-indigo-700 transition-colors flex items-center justify-center space-x-2 whitespace-nowrap"
                    >
                      <UploadCloud size={18} />
                      <span>Upload File</span>
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto bg-white rounded-2xl shadow-sm border border-slate-100 p-4">
                  {isAnalyzingPqFolder && (
                    <div className="mb-6 p-6 bg-indigo-50 rounded-xl border border-indigo-100 text-center flex flex-col items-center justify-center">
                      <div className="w-10 h-10 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin mb-3"></div>
                      <p className="text-indigo-700 font-medium">Analyzing previous questions in this folder...</p>
                      <button 
                        onClick={cancelPqAnalysis}
                        className="mt-4 px-4 py-2 bg-white text-red-500 rounded-lg font-medium hover:bg-red-50 transition-colors text-sm"
                      >
                        Cancel Analysis
                      </button>
                    </div>
                  )}
                  
                  {pqFolderAnalysisResults && (
                    <div className="mb-8 bg-white border border-indigo-100 rounded-2xl shadow-sm overflow-hidden">
                      <div className="bg-indigo-50 p-4 border-b border-indigo-100 flex justify-between items-center">
                        <h3 className="font-bold text-indigo-900 flex items-center">
                          <Lightbulb className="mr-2 text-indigo-600" size={20} />
                          Folder Analysis Results
                        </h3>
                        <button 
                          onClick={() => setPqFolderAnalysisResults(null)}
                          className="p-1.5 text-indigo-400 hover:text-indigo-600 hover:bg-indigo-100 rounded-lg transition-colors"
                        >
                          <X size={18} />
                        </button>
                      </div>
                      <div className="p-6 max-h-[60vh] overflow-y-auto space-y-8">
                        {/* Previous Questions Section */}
                        <div>
                          <h4 className="text-lg font-bold text-slate-800 mb-4 flex items-center">
                            <FileQuestion className="mr-2 text-indigo-600" size={20} />
                            Extracted Previous Questions
                          </h4>
                          <div className="grid gap-4">
                            {pqFolderAnalysisResults.previous?.map((q: any, idx: number) => (
                              <div key={idx} className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm relative group">
                                <div className="absolute top-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity">
                                  <button 
                                    onClick={() => saveQuestion(q, 'previous')}
                                    className="p-2 bg-indigo-50 text-indigo-600 rounded-lg hover:bg-indigo-100 flex items-center space-x-1 text-xs font-medium"
                                  >
                                    <Save size={14} /> <span>Save</span>
                                  </button>
                                </div>
                                <span className="inline-block px-2 py-1 bg-slate-100 text-slate-600 text-xs font-bold rounded mb-2">Year: {q.year || 'N/A'}</span>
                                <div className="font-semibold text-slate-800 mb-2 pr-20 markdown-body prose prose-sm max-w-none">
                                  <Markdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{q.question}</Markdown>
                                </div>
                                <div className="text-sm text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-100 markdown-body prose prose-sm max-w-none">
                                  <span className="font-medium text-slate-700 block mb-1">Answer/Hint:</span>
                                  <Markdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{q.answer}</Markdown>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Suggestions Section */}
                        <div>
                          <h4 className="text-lg font-bold text-slate-800 mb-4 flex items-center">
                            <Zap className="mr-2 text-amber-500" size={20} />
                            Highly Probable Suggestions
                          </h4>
                          <div className="grid gap-4">
                            {pqFolderAnalysisResults.suggestions?.map((q: any, idx: number) => (
                              <div key={idx} className="bg-white p-5 rounded-xl border border-amber-100 shadow-sm relative group">
                                <div className="absolute top-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity">
                                  <button 
                                    onClick={() => saveQuestion(q, 'suggestion')}
                                    className="p-2 bg-amber-50 text-amber-600 rounded-lg hover:bg-amber-100 flex items-center space-x-1 text-xs font-medium"
                                  >
                                    <Save size={14} /> <span>Save</span>
                                  </button>
                                </div>
                                <span className="inline-block px-2 py-1 bg-amber-100 text-amber-700 text-xs font-bold rounded mb-2">Suggestion</span>
                                <div className="font-semibold text-slate-800 mb-2 pr-20 markdown-body prose prose-sm max-w-none">
                                  <Markdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{q.question}</Markdown>
                                </div>
                                <div className="text-sm text-slate-600 bg-amber-50/50 p-3 rounded-lg border border-amber-50 markdown-body prose prose-sm max-w-none">
                                  <span className="font-medium text-slate-700 block mb-1">Answer/Hint:</span>
                                  <Markdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{q.answer}</Markdown>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {prevQuestions.filter(q => (q.parentId || null) === currentPqFolderId).length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-slate-400 p-8 text-center">
                      <FileQuestion size={48} className="mb-4 opacity-20" />
                      <p>No previous questions or folders here.</p>
                    </div>
                  ) : (
                    <div className="space-y-6">
                      {/* Folders */}
                      {prevQuestions.filter(q => (q.parentId || null) === currentPqFolderId && q.isFolder).length > 0 && (
                        <div>
                          <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-3">Folders</h3>
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                            {prevQuestions.filter(q => (q.parentId || null) === currentPqFolderId && q.isFolder).map(folder => (
                              <div 
                                key={folder.id}
                                onDoubleClick={() => setCurrentPqFolderId(folder.id)}
                                className="group relative bg-slate-50 border border-slate-200 rounded-xl p-4 hover:border-indigo-300 hover:bg-indigo-50/50 transition-all cursor-pointer flex flex-col items-center text-center"
                              >
                                <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                  <button 
                                    onClick={(e) => { e.stopPropagation(); setPrevQuestions(prev => prev.filter(item => item.id !== folder.id && item.parentId !== folder.id)); }}
                                    className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                                <Folder size={40} className="text-indigo-400 mb-2" />
                                <p className="font-medium text-slate-700 text-sm truncate w-full">{folder.fileName}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Files grouped by subject */}
                      {Array.from(new Set(prevQuestions.filter(q => (q.parentId || null) === currentPqFolderId && !q.isFolder).map(q => q.subject))).map(subject => (
                        <div key={subject}>
                          <h3 className="text-lg font-bold text-slate-800 mb-3 border-b border-slate-100 pb-2">{subject}</h3>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {prevQuestions.filter(q => (q.parentId || null) === currentPqFolderId && !q.isFolder && q.subject === subject).sort((a, b) => b.year.localeCompare(a.year)).map(q => (
                              <div key={q.id} className="group relative border border-slate-200 rounded-xl p-4 hover:border-indigo-300 hover:shadow-md transition-all bg-slate-50">
                                <div className="flex justify-between items-start mb-3">
                                  <span className="px-2.5 py-1 bg-indigo-100 text-indigo-700 text-xs font-bold rounded-md">{q.year}</span>
                                  <button 
                                    onClick={() => setPrevQuestions(prev => prev.filter(item => item.id !== q.id))}
                                    className="text-slate-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                </div>
                                <div className="flex items-center space-x-3 mb-4">
                                  <div className="w-10 h-10 rounded-lg bg-white flex items-center justify-center shadow-sm">
                                    {getFileIcon(q.type, q.fileName)}
                                  </div>
                                  <p className="text-sm font-medium text-slate-700 truncate" title={q.fileName}>{q.fileName}</p>
                                </div>
                                <div className="flex space-x-2">
                                  {q.type.includes('pdf') && (
                                    <button 
                                      onClick={() => setViewingPdf(q as any)}
                                      className="flex-1 py-1.5 bg-white border border-slate-200 text-slate-600 rounded-lg text-xs font-medium hover:bg-slate-50 transition-colors flex items-center justify-center space-x-1"
                                    >
                                      <Eye size={14} /> <span>View</span>
                                    </button>
                                  )}
                                  <a 
                                    href={q.fileUrl} 
                                    download={q.fileName}
                                    className="flex-1 py-1.5 bg-indigo-50 text-indigo-600 rounded-lg text-xs font-medium hover:bg-indigo-100 transition-colors flex items-center justify-center space-x-1"
                                  >
                                    <Download size={14} /> <span>Download</span>
                                  </a>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Suggestions & Analysis View */}
            {activeTab === 'suggestions' && (
              <div className="h-full flex flex-col animate-in fade-in duration-300">
                <header className="mb-6 flex justify-between items-end">
                  <div>
                    <h1 className="text-2xl font-bold text-slate-900">Suggestions & Analysis</h1>
                    <p className="text-slate-500 text-sm mt-1">Analyze chapters to get previous questions and new suggestions.</p>
                  </div>
                  <div className="flex bg-slate-100 p-1 rounded-lg">
                    <button 
                      onClick={() => setSuggestionTab('analyze')}
                      className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${suggestionTab === 'analyze' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                    >
                      Analyze
                    </button>
                    <button 
                      onClick={() => setSuggestionTab('saved')}
                      className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center space-x-1 ${suggestionTab === 'saved' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                    >
                      <Bookmark size={14} />
                      <span>Saved Q&A</span>
                    </button>
                  </div>
                </header>

                {suggestionTab === 'analyze' ? (
                  <div className="flex-1 flex flex-col min-h-0">
                    <form onSubmit={analyzeChapter} className="mb-6 bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex flex-col sm:flex-row gap-4">
                      <div className="flex-1">
                        <input
                          type="text"
                          value={chapterName}
                          onChange={e => setChapterName(e.target.value)}
                          placeholder="Enter chapter or topic name (e.g., Thermodynamics)"
                          className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                      <div className="flex items-center space-x-2">
                        <input 
                          type="file" 
                          className="hidden" 
                          ref={chapterFileRef}
                          onChange={e => setChapterFile(e.target.files?.[0] || null)}
                          accept="application/pdf,text/plain"
                        />
                        <button 
                          type="button"
                          onClick={() => chapterFileRef.current?.click()}
                          className={`px-4 py-3 rounded-xl border border-slate-200 font-medium transition-colors flex items-center space-x-2 ${chapterFile ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-white text-slate-600 hover:bg-slate-50'}`}
                        >
                          <Paperclip size={18} />
                          <span className="hidden sm:inline">{chapterFile ? 'File Attached' : 'Attach PDF'}</span>
                        </button>
                        <button 
                          type="submit"
                          disabled={isAnalyzingSuggestions || (!chapterName.trim() && !chapterFile)}
                          className="px-6 py-3 bg-indigo-600 text-white rounded-xl font-medium shadow-sm hover:bg-indigo-700 disabled:opacity-50 transition-colors flex items-center space-x-2"
                        >
                          {isAnalyzingSuggestions ? (
                            <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                          ) : (
                            <Lightbulb size={18} />
                          )}
                          <span>Analyze</span>
                        </button>
                        {isAnalyzingSuggestions && (
                          <button 
                            type="button"
                            onClick={cancelAnalysis}
                            className="px-4 py-3 bg-red-50 text-red-600 rounded-xl font-medium hover:bg-red-100 transition-colors flex items-center space-x-2"
                          >
                            <X size={18} />
                            <span className="hidden sm:inline">Cancel</span>
                          </button>
                        )}
                      </div>
                    </form>

                    <div className="flex-1 overflow-y-auto bg-slate-50 rounded-2xl border border-slate-100 p-4 sm:p-6">
                      {!suggestionResults && !isAnalyzingSuggestions && (
                        <div className="h-full flex flex-col items-center justify-center text-slate-400 text-center">
                          <Lightbulb size={48} className="mb-4 opacity-20" />
                          <p>Enter a chapter name or upload a PDF to generate analysis.</p>
                        </div>
                      )}
                      
                      {isAnalyzingSuggestions && (
                        <div className="h-full flex flex-col items-center justify-center text-indigo-500 text-center">
                          <div className="w-12 h-12 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin mb-4"></div>
                          <p className="font-medium">Analyzing chapter and generating questions...</p>
                        </div>
                      )}

                      {suggestionResults && (
                        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                          {/* Previous Questions Section */}
                          <div>
                            <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center">
                              <FileQuestion className="mr-2 text-indigo-600" size={20} />
                              Previous Year Questions Analysis
                            </h3>
                            <div className="grid gap-4">
                              {suggestionResults.previous?.map((q: any, idx: number) => (
                                <div key={idx} className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm relative group">
                                  <div className="absolute top-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <button 
                                      onClick={() => saveQuestion(q, 'previous')}
                                      className="p-2 bg-indigo-50 text-indigo-600 rounded-lg hover:bg-indigo-100 flex items-center space-x-1 text-xs font-medium"
                                    >
                                      <Save size={14} /> <span>Save</span>
                                    </button>
                                  </div>
                                  <span className="inline-block px-2 py-1 bg-slate-100 text-slate-600 text-xs font-bold rounded mb-2">Year: {q.year || 'N/A'}</span>
                                  <div className="font-semibold text-slate-800 mb-2 pr-20 markdown-body prose prose-sm max-w-none">
                                    <Markdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{q.question}</Markdown>
                                  </div>
                                  <div className="text-sm text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-100 markdown-body prose prose-sm max-w-none">
                                    <span className="font-medium text-slate-700 block mb-1">Answer/Hint:</span>
                                    <Markdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{q.answer}</Markdown>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Suggestions Section */}
                          <div>
                            <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center">
                              <Lightbulb className="mr-2 text-amber-500" size={20} />
                              Highly Probable Suggestions
                            </h3>
                            <div className="grid gap-4">
                              {suggestionResults.suggestions?.map((q: any, idx: number) => (
                                <div key={idx} className="bg-white p-5 rounded-xl border border-amber-100 shadow-sm relative group">
                                  <div className="absolute top-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <button 
                                      onClick={() => saveQuestion(q, 'suggestion')}
                                      className="p-2 bg-amber-50 text-amber-600 rounded-lg hover:bg-amber-100 flex items-center space-x-1 text-xs font-medium"
                                    >
                                      <Save size={14} /> <span>Save</span>
                                    </button>
                                  </div>
                                  <span className="inline-block px-2 py-1 bg-amber-100 text-amber-700 text-xs font-bold rounded mb-2">Suggestion</span>
                                  <div className="font-semibold text-slate-800 mb-2 pr-20 markdown-body prose prose-sm max-w-none">
                                    <Markdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{q.question}</Markdown>
                                  </div>
                                  <div className="text-sm text-slate-600 bg-amber-50/50 p-3 rounded-lg border border-amber-50 markdown-body prose prose-sm max-w-none">
                                    <span className="font-medium text-slate-700 block mb-1">Answer/Hint:</span>
                                    <Markdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{q.answer}</Markdown>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Extracted from PDF Section */}
                          {suggestionResults.extractedFromPdf && suggestionResults.extractedFromPdf.length > 0 && (
                            <div>
                              <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center mt-8">
                                <FileText className="mr-2 text-emerald-600" size={20} />
                                Questions Extracted from Uploaded PDF
                              </h3>
                              <div className="grid gap-4">
                                {suggestionResults.extractedFromPdf.map((q: any, idx: number) => (
                                  <div key={idx} className="bg-white p-5 rounded-xl border border-emerald-100 shadow-sm relative group">
                                    <div className="absolute top-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity">
                                      <button 
                                        onClick={() => saveQuestion(q, 'previous')}
                                        className="p-2 bg-emerald-50 text-emerald-600 rounded-lg hover:bg-emerald-100 flex items-center space-x-1 text-xs font-medium"
                                      >
                                        <Save size={14} /> <span>Save</span>
                                      </button>
                                    </div>
                                    <span className="inline-block px-2 py-1 bg-emerald-100 text-emerald-700 text-xs font-bold rounded mb-2">
                                      Source: {q.source || 'Uploaded PDF'}
                                    </span>
                                    <div className="font-semibold text-slate-800 mb-2 pr-20 markdown-body prose prose-sm max-w-none">
                                      <Markdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{q.question}</Markdown>
                                    </div>
                                    <div className="text-sm text-slate-600 bg-emerald-50/50 p-3 rounded-lg border border-emerald-50 markdown-body prose prose-sm max-w-none">
                                      <span className="font-medium text-slate-700 block mb-1">Answer/Hint:</span>
                                      <Markdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{q.answer}</Markdown>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto bg-white rounded-2xl shadow-sm border border-slate-100 p-4 sm:p-6">
                    {savedQuestions.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-slate-400 text-center">
                        <Bookmark size={48} className="mb-4 opacity-20" />
                        <p>No saved questions yet.</p>
                        <p className="text-sm">Analyze a chapter and save important questions here.</p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {savedQuestions.map(q => (
                          <div key={q.id} className="border border-slate-200 rounded-xl p-5 relative group">
                            <div className="absolute top-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button 
                                onClick={() => setSavedQuestions(prev => prev.filter(item => item.id !== q.id))}
                                className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                            <div className="mb-2">
                              {q.type === 'previous' ? (
                                <span className="inline-block px-2 py-1 bg-indigo-100 text-indigo-700 text-xs font-bold rounded">Previous Year: {q.year}</span>
                              ) : (
                                <span className="inline-block px-2 py-1 bg-amber-100 text-amber-700 text-xs font-bold rounded">Suggestion</span>
                              )}
                            </div>
                            <div className="font-semibold text-slate-800 mb-3 pr-12 markdown-body prose prose-sm max-w-none">
                              <Markdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{q.question}</Markdown>
                            </div>
                            <div className="text-sm text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-100 markdown-body prose prose-sm max-w-none">
                              <Markdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{q.answer}</Markdown>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Handwriting Notes View */}
            {activeTab === 'handwriting' && (
              <HandwritingNotes />
            )}

            {/* Syllabus Progress View */}
            {activeTab === 'syllabus' && (
              <SyllabusManager />
            )}

            {/* Text to PDF View */}
            {activeTab === 'text-to-pdf' && (
              <TextToPdf />
            )}

            {/* AI Tutor View */}
            {activeTab === 'ai-tutor' && (
              <div className="h-full flex flex-col bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden animate-in fade-in duration-300">
                <div className="p-4 border-b border-slate-100 bg-slate-50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600">
                      <GraduationCap size={20} />
                    </div>
                    <div>
                      <h2 className="font-semibold text-slate-800">AI Tutor</h2>
                      <p className="text-xs text-slate-500">Powered by Gemini</p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-2 w-full sm:w-auto">
                    <select
                      value={studyMode}
                      onChange={(e) => setStudyMode(e.target.value as any)}
                      className="flex-1 sm:flex-none px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="general">General Mode</option>
                      <option value="math">Math Mode</option>
                      <option value="history">History Mode</option>
                      <option value="science">Science Mode</option>
                      <option value="literature">Literature Mode</option>
                    </select>
                    <button 
                      onClick={() => {
                        if (confirm('Are you sure you want to clear the chat history?')) {
                          setMessages([{ role: 'model', text: 'হ্যালো! আমি আপনার এআই স্টাডি অ্যাসিস্ট্যান্ট। আপনার পড়াশোনার যেকোনো বিষয়ে সাহায্য করতে আমি প্রস্তুত। আজ কী শিখতে চান?' }]);
                          // Re-initialize chat to clear SDK history
                          if (aiRef.current) {
                            let modeInstruction = "";
                            switch (studyMode) {
                              case 'math': modeInstruction = "You are in Math Mode. Tailor your explanations to mathematics, focusing on algebraic, geometric, or calculus examples where applicable. Use step-by-step problem solving and clearly state formulas."; break;
                              case 'history': modeInstruction = "You are in History Mode. Tailor your explanations to history, focusing on historical context, timelines, causes and effects, and significant figures. Provide dates and locations where relevant."; break;
                              case 'science': modeInstruction = "You are in Science Mode. Tailor your explanations to scientific disciplines (physics, chemistry, biology). Focus on the scientific method, empirical evidence, and clear definitions of scientific terms."; break;
                              case 'literature': modeInstruction = "You are in Literature Mode. Tailor your explanations to literature, focusing on themes, character analysis, literary devices, and historical context of the works."; break;
                              default: modeInstruction = "You are in General Study Mode. Provide well-rounded explanations suitable for a variety of subjects.";
                            }
                            chatRef.current = aiRef.current.chats.create({
                              model: "gemini-3-flash-preview",
                              config: {
                                systemInstruction: `You are a helpful, encouraging, and highly knowledgeable university tutor. You help students understand complex topics, summarize notes, and prepare for exams. Answer clearly and concisely. Provide step-by-step explanations for complex problems, breaking them down into easily understandable parts. You can speak Bengali if the user asks or if it's appropriate. Provide structured answers with bullet points when explaining concepts. ${modeInstruction}`
                              }
                            });
                          }
                        }
                      }}
                      className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                      title="Clear Chat"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-6">
                  {messages.map((msg, idx) => (
                    <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[85%] md:max-w-[75%] rounded-2xl px-5 py-3.5 ${
                        msg.role === 'user' 
                          ? 'bg-indigo-600 text-white rounded-br-sm' 
                          : 'bg-slate-100 text-slate-800 rounded-bl-sm'
                      }`}>
                        {msg.role === 'user' ? (
                          <div className="space-y-2">
                            {msg.attachments && msg.attachments.length > 0 && (
                              <div className="flex flex-wrap gap-2 mb-2">
                                {msg.attachments.map((attachment, idx) => (
                                  <div key={idx} className="bg-indigo-700/50 rounded-lg p-2 flex items-center space-x-2 text-sm max-w-xs">
                                    {attachment.type.startsWith('image/') ? (
                                      <img src={attachment.url} alt="attachment" className="w-10 h-10 object-cover rounded" />
                                    ) : (
                                      <FileText size={20} className="text-indigo-200" />
                                    )}
                                    <span className="truncate text-indigo-100">{attachment.name}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                            {msg.text && <p className="whitespace-pre-wrap">{msg.text}</p>}
                          </div>
                        ) : (
                          <div className="markdown-body prose prose-sm prose-slate max-w-none">
                            <Markdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{msg.text}</Markdown>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  {isLoading && (
                    <div className="flex justify-start">
                      <div className="bg-slate-100 rounded-2xl rounded-bl-sm px-5 py-4 flex space-x-2 items-center">
                        <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                        <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                        <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                      </div>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                <div className="p-4 border-t border-slate-100 bg-white">
                  {selectedAiFiles.length > 0 && (
                    <div className="mb-3 flex flex-wrap gap-2">
                      {selectedAiFiles.map((file, idx) => (
                        <div key={idx} className="flex items-center justify-between bg-indigo-50 border border-indigo-100 rounded-lg p-2 max-w-xs">
                          <div className="flex items-center space-x-2 overflow-hidden">
                            <Paperclip size={16} className="text-indigo-500 flex-shrink-0" />
                            <span className="text-sm text-indigo-700 truncate">{file.name}</span>
                          </div>
                          <button 
                            onClick={() => setSelectedAiFiles(prev => prev.filter((_, i) => i !== idx))}
                            className="text-indigo-400 hover:text-indigo-600 p-1 ml-2"
                          >
                            <X size={16} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <form onSubmit={sendMessage} className="flex space-x-2">
                    <input 
                      type="file" 
                      className="hidden" 
                      ref={aiFileInputRef}
                      onChange={handleAiFileSelect}
                      accept="image/*,application/pdf,text/plain"
                      multiple
                    />
                    <button 
                      type="button"
                      onClick={() => aiFileInputRef.current?.click()}
                      className="p-3 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors flex-shrink-0"
                      title="Attach file"
                    >
                      <Paperclip size={20} />
                    </button>
                    <input
                      type="text"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      placeholder="Ask a question or attach files..."
                      className="flex-1 px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent bg-slate-50"
                      disabled={isLoading}
                    />
                    <button 
                      type="submit"
                      disabled={(!input.trim() && selectedAiFiles.length === 0) || isLoading}
                      className="px-5 py-3 bg-indigo-600 text-white rounded-xl font-medium shadow-sm hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center flex-shrink-0"
                    >
                      <Send size={20} />
                    </button>
                  </form>
                </div>
              </div>
            )}

            {/* Formulas View */}
            {activeTab === 'formulas' && (
              <div className="h-full flex flex-col animate-in fade-in duration-300">
                <header className="mb-6">
                  <h1 className="text-2xl font-bold text-slate-900">Formula Vault</h1>
                  <p className="text-slate-500 text-sm mt-1">Automatically extracted formulas from your uploaded PDFs.</p>
                </header>
                
                <div className="flex-1 overflow-y-auto bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
                  {Object.keys(isExtracting).some(k => isExtracting[k]) && (
                    <div className="mb-6 p-4 bg-indigo-50 border border-indigo-100 rounded-xl flex items-center space-x-3 text-indigo-700">
                      <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
                      <span className="text-sm font-medium">AI is currently extracting formulas from recently uploaded PDFs...</span>
                    </div>
                  )}
                  
                  {formulas.length === 0 && !Object.keys(isExtracting).some(k => isExtracting[k]) ? (
                    <div className="h-full flex flex-col items-center justify-center text-slate-400 p-8 text-center">
                      <Sigma size={48} className="mb-4 opacity-20" />
                      <p>No formulas extracted yet.</p>
                      <p className="text-sm">Upload a PDF containing formulas in the File Manager to see them here.</p>
                    </div>
                  ) : (
                    <div className="space-y-6">
                      {formulas.map(formula => (
                        <div key={formula.id} className="border border-slate-200 rounded-xl p-5 hover:border-indigo-200 transition-colors">
                          <div className="flex justify-between items-start mb-4">
                            <div className="flex items-center space-x-2">
                              <FileText size={18} className="text-red-500" />
                              <h3 className="font-bold text-slate-800">{formula.fileName}</h3>
                            </div>
                            <div className="flex items-center space-x-2">
                              <button 
                                onClick={() => downloadFormulaPdf(formula, `formula-content-${formula.id}`)}
                                className="text-slate-400 hover:text-indigo-600 transition-colors bg-white p-1.5 rounded-lg border border-slate-200 hover:border-indigo-200 shadow-sm"
                                title="Download formulas as PDF"
                              >
                                <Download size={16} />
                              </button>
                              <button 
                                onClick={() => setFormulas(prev => prev.filter(f => f.id !== formula.id))}
                                className="text-slate-400 hover:text-red-500 transition-colors bg-white p-1.5 rounded-lg border border-slate-200 hover:border-red-200 shadow-sm"
                                title="Delete formulas"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </div>
                          <div id={`formula-content-${formula.id}`} className="markdown-body prose prose-sm prose-slate max-w-none bg-slate-50 p-4 rounded-lg overflow-x-auto">
                            <Markdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{formula.content}</Markdown>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Game View */}
            {activeTab === 'game' && (
              <div className="h-full flex flex-col animate-in fade-in duration-300">
                <header className="mb-6">
                  <h1 className="text-2xl font-bold text-slate-900">Take a Break</h1>
                  <p className="text-slate-500 text-sm mt-1">Refresh your mind with quick mini-games.</p>
                  
                  <div className="flex space-x-2 mt-4 overflow-x-auto pb-2">
                    <button 
                      onClick={() => setActiveGame('memory')}
                      className={`px-4 py-2 rounded-xl font-medium whitespace-nowrap transition-colors ${activeGame === 'memory' ? 'bg-indigo-600 text-white shadow-sm' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'}`}
                    >
                      Memory Match
                    </button>
                    <button 
                      onClick={() => setActiveGame('tictactoe')}
                      className={`px-4 py-2 rounded-xl font-medium whitespace-nowrap transition-colors ${activeGame === 'tictactoe' ? 'bg-indigo-600 text-white shadow-sm' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'}`}
                    >
                      Tic-Tac-Toe
                    </button>
                    <button 
                      onClick={() => setActiveGame('reaction')}
                      className={`px-4 py-2 rounded-xl font-medium whitespace-nowrap transition-colors ${activeGame === 'reaction' ? 'bg-indigo-600 text-white shadow-sm' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'}`}
                    >
                      Reaction Test
                    </button>
                    <button 
                      onClick={() => setActiveGame('typing')}
                      className={`px-4 py-2 rounded-xl font-medium whitespace-nowrap transition-colors ${activeGame === 'typing' ? 'bg-indigo-600 text-white shadow-sm' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'}`}
                    >
                      Typing Test
                    </button>
                    <button 
                      onClick={() => setActiveGame('math')}
                      className={`px-4 py-2 rounded-xl font-medium whitespace-nowrap transition-colors ${activeGame === 'math' ? 'bg-indigo-600 text-white shadow-sm' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'}`}
                    >
                      Quick Math
                    </button>
                    <button 
                      onClick={() => setActiveGame('scramble')}
                      className={`px-4 py-2 rounded-xl font-medium whitespace-nowrap transition-colors ${activeGame === 'scramble' ? 'bg-indigo-600 text-white shadow-sm' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'}`}
                    >
                      Word Scramble
                    </button>
                    <button 
                      onClick={() => setActiveGame('colormatch')}
                      className={`px-4 py-2 rounded-xl font-medium whitespace-nowrap transition-colors ${activeGame === 'colormatch' ? 'bg-indigo-600 text-white shadow-sm' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'}`}
                    >
                      Color Match
                    </button>
                    <button 
                      onClick={() => setActiveGame('ludo')}
                      className={`px-4 py-2 rounded-xl font-medium whitespace-nowrap transition-colors ${activeGame === 'ludo' ? 'bg-indigo-600 text-white shadow-sm' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'}`}
                    >
                      Ludo
                    </button>
                  </div>
                </header>

                <div className="flex-1 flex items-center justify-center bg-white rounded-2xl shadow-sm border border-slate-100 p-6 overflow-hidden">
                  {activeGame === 'memory' && (
                    <div className="w-full max-w-lg flex flex-col items-center">
                      <div className="flex justify-between items-center w-full mb-6">
                        <div className="bg-slate-50 px-4 py-2 rounded-xl border border-slate-100 font-medium text-slate-700">
                          Moves: <span className="text-indigo-600">{moves}</span>
                        </div>
                        <button 
                          onClick={initializeGame}
                          className="px-4 py-2 bg-indigo-50 text-indigo-600 rounded-xl font-medium hover:bg-indigo-100 transition-colors flex items-center space-x-2"
                        >
                          <RotateCcw size={18} />
                          <span className="hidden sm:inline">Restart</span>
                        </button>
                      </div>
                      
                      {gameWon ? (
                        <div className="text-center animate-in zoom-in duration-500 py-12">
                          <div className="w-24 h-24 bg-yellow-100 text-yellow-500 rounded-full flex items-center justify-center mx-auto mb-6">
                            <Trophy size={48} />
                          </div>
                          <h2 className="text-3xl font-bold text-slate-800 mb-2">You Won!</h2>
                          <p className="text-slate-500 mb-8">Completed in {moves} moves. Great focus!</p>
                          <button 
                            onClick={initializeGame}
                            className="px-8 py-3 bg-indigo-600 text-white rounded-xl font-medium shadow-sm hover:bg-indigo-700 transition-colors"
                          >
                            Play Again
                          </button>
                        </div>
                      ) : (
                        <div className="grid grid-cols-4 gap-3 sm:gap-4 w-full">
                          {cards.map(card => (
                            <div 
                              key={card.id}
                              onClick={() => handleCardClick(card.id)}
                              className={`aspect-square rounded-xl sm:rounded-2xl cursor-pointer transition-all duration-300 transform perspective-1000 ${
                                card.isFlipped || card.isMatched 
                                  ? 'bg-indigo-50 border-2 border-indigo-200 rotate-y-180' 
                                  : 'bg-slate-800 hover:bg-slate-700 hover:scale-105 shadow-md'
                              } flex items-center justify-center text-3xl sm:text-4xl`}
                              style={{ transformStyle: 'preserve-3d' }}
                            >
                              <div className={`transition-opacity duration-300 ${card.isFlipped || card.isMatched ? 'opacity-100' : 'opacity-0'}`}>
                                {card.icon}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {activeGame === 'tictactoe' && (
                    <div className="w-full max-w-sm flex flex-col items-center">
                      <div className="flex justify-between items-center w-full mb-8">
                        <div className="bg-slate-50 px-4 py-2 rounded-xl border border-slate-100 font-medium text-slate-700">
                          {tttWinner ? (
                            tttWinner === 'Draw' ? 'Draw!' : `Winner: ${tttWinner}`
                          ) : (
                            `Next Player: ${xIsNext ? 'X' : 'O'}`
                          )}
                        </div>
                        <button 
                          onClick={resetTtt}
                          className="px-4 py-2 bg-indigo-50 text-indigo-600 rounded-xl font-medium hover:bg-indigo-100 transition-colors flex items-center space-x-2"
                        >
                          <RotateCcw size={18} />
                          <span className="hidden sm:inline">Restart</span>
                        </button>
                      </div>
                      
                      <div className="grid grid-cols-3 gap-2 sm:gap-3 w-full aspect-square bg-slate-200 p-2 sm:p-3 rounded-2xl">
                        {board.map((cell, idx) => (
                          <button
                            key={idx}
                            onClick={() => handleTttClick(idx)}
                            className={`bg-white rounded-xl text-5xl sm:text-6xl font-bold flex items-center justify-center transition-colors ${!cell && !tttWinner ? 'hover:bg-slate-50' : ''} ${cell === 'X' ? 'text-indigo-500' : 'text-rose-500'}`}
                            disabled={!!cell || !!tttWinner}
                          >
                            {cell}
                          </button>
                        ))}
                      </div>
                      
                      {tttWinner && (
                        <div className="mt-8 text-center animate-in fade-in zoom-in duration-300">
                          <h3 className="text-2xl font-bold text-slate-800 mb-4">
                            {tttWinner === 'Draw' ? "It's a Draw!" : `${tttWinner} Wins!`}
                          </h3>
                          <button 
                            onClick={resetTtt}
                            className="px-8 py-3 bg-indigo-600 text-white rounded-xl font-medium shadow-sm hover:bg-indigo-700 transition-colors"
                          >
                            Play Again
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {activeGame === 'reaction' && (
                    <div className="w-full max-w-md flex flex-col items-center h-full justify-center">
                      <div 
                        onClick={handleReactionClick}
                        className={`w-full aspect-video sm:aspect-square max-h-96 rounded-3xl flex flex-col items-center justify-center cursor-pointer transition-colors select-none shadow-sm border-4 ${
                          reactionState === 'idle' ? 'bg-indigo-50 border-indigo-100 text-indigo-800 hover:bg-indigo-100' :
                          reactionState === 'waiting' ? 'bg-rose-500 border-rose-600 text-white' :
                          reactionState === 'ready' ? 'bg-emerald-500 border-emerald-600 text-white' :
                          reactionState === 'tooEarly' ? 'bg-amber-500 border-amber-600 text-white' :
                          'bg-indigo-600 border-indigo-700 text-white'
                        }`}
                      >
                        {reactionState === 'idle' && (
                          <>
                            <Zap size={48} className="mb-4 text-indigo-400" />
                            <h2 className="text-2xl font-bold mb-2">Reaction Time Test</h2>
                            <p className="text-indigo-600/80 font-medium">Click to start</p>
                          </>
                        )}
                        {reactionState === 'waiting' && (
                          <>
                            <h2 className="text-3xl font-bold mb-2">Wait for green...</h2>
                          </>
                        )}
                        {reactionState === 'ready' && (
                          <>
                            <h2 className="text-4xl font-bold mb-2">CLICK!</h2>
                          </>
                        )}
                        {reactionState === 'tooEarly' && (
                          <>
                            <h2 className="text-3xl font-bold mb-2">Too early!</h2>
                            <p className="text-white/80 font-medium">Click to try again</p>
                          </>
                        )}
                        {reactionState === 'clicked' && (
                          <>
                            <h2 className="text-4xl font-bold mb-2">{reactionTime} ms</h2>
                            <p className="text-white/80 font-medium">Click to try again</p>
                          </>
                        )}
                      </div>
                      
                      {reactionTime !== null && reactionState === 'clicked' && (
                        <div className="mt-8 text-center animate-in fade-in slide-in-from-bottom-4">
                          <p className="text-slate-500 font-medium">
                            {reactionTime < 200 ? 'Lightning fast! ⚡' : 
                             reactionTime < 300 ? 'Great reflexes! 🚀' : 
                             reactionTime < 400 ? 'Not bad! 👍' : 
                             'A bit slow, try again! 🐢'}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {activeGame === 'typing' && (
                    <div className="w-full max-w-2xl flex flex-col items-center">
                      {typingState === 'idle' && (
                        <div className="text-center">
                          <div className="w-20 h-20 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center mx-auto mb-6">
                            <span className="text-4xl">⌨️</span>
                          </div>
                          <h2 className="text-2xl font-bold text-slate-800 mb-2">Typing Speed Test</h2>
                          <p className="text-slate-500 mb-8">Test your typing speed and accuracy.</p>
                          <button 
                            onClick={startTypingTest}
                            className="px-8 py-3 bg-indigo-600 text-white rounded-xl font-medium shadow-sm hover:bg-indigo-700 transition-colors"
                          >
                            Start Test
                          </button>
                        </div>
                      )}

                      {typingState === 'playing' && (
                        <div className="w-full animate-in fade-in duration-300">
                          <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100 mb-6 relative">
                            <p className="text-xl font-medium text-slate-700 leading-relaxed select-none">
                              {typingText.split('').map((char, index) => {
                                let color = 'text-slate-400';
                                if (index < typingInput.length) {
                                  color = typingInput[index] === char ? 'text-emerald-500' : 'text-rose-500 bg-rose-100 rounded-sm';
                                } else if (index === typingInput.length) {
                                  color = 'text-slate-700 bg-indigo-100 rounded-sm';
                                }
                                return <span key={index} className={color}>{char}</span>;
                              })}
                            </p>
                          </div>
                          <input
                            type="text"
                            value={typingInput}
                            onChange={handleTypingChange}
                            className="w-full p-4 text-lg border-2 border-indigo-200 rounded-xl focus:outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-50 transition-all font-mono"
                            placeholder="Start typing here..."
                            autoFocus
                            autoComplete="off"
                            spellCheck="false"
                          />
                        </div>
                      )}

                      {typingState === 'finished' && (
                        <div className="text-center animate-in zoom-in duration-500 py-8">
                          <h2 className="text-3xl font-bold text-slate-800 mb-8">Test Complete!</h2>
                          
                          <div className="flex justify-center space-x-8 mb-10">
                            <div className="bg-indigo-50 p-6 rounded-2xl border border-indigo-100 min-w-[140px]">
                              <p className="text-sm text-indigo-600 font-medium mb-1">Speed</p>
                              <p className="text-4xl font-bold text-indigo-900">{typingWpm} <span className="text-lg font-medium text-indigo-500">WPM</span></p>
                            </div>
                            <div className="bg-emerald-50 p-6 rounded-2xl border border-emerald-100 min-w-[140px]">
                              <p className="text-sm text-emerald-600 font-medium mb-1">Accuracy</p>
                              <p className="text-4xl font-bold text-emerald-900">{typingAccuracy}%</p>
                            </div>
                          </div>

                          <button 
                            onClick={startTypingTest}
                            className="px-8 py-3 bg-indigo-600 text-white rounded-xl font-medium shadow-sm hover:bg-indigo-700 transition-colors flex items-center justify-center space-x-2 mx-auto"
                          >
                            <RotateCcw size={18} />
                            <span>Try Again</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {activeGame === 'math' && (
                    <div className="w-full max-w-lg flex flex-col items-center">
                      {mathState === 'idle' && (
                        <div className="text-center">
                          <div className="w-20 h-20 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center mx-auto mb-6">
                            <span className="text-4xl">🧮</span>
                          </div>
                          <h2 className="text-2xl font-bold text-slate-800 mb-2">Quick Math</h2>
                          <p className="text-slate-500 mb-8">Solve as many equations as you can in 30 seconds.</p>
                          <button 
                            onClick={startMathGame}
                            className="px-8 py-3 bg-indigo-600 text-white rounded-xl font-medium shadow-sm hover:bg-indigo-700 transition-colors"
                          >
                            Start Game
                          </button>
                        </div>
                      )}

                      {mathState === 'playing' && (
                        <div className="w-full animate-in fade-in duration-300">
                          <div className="flex justify-between items-center mb-8">
                            <div className="bg-slate-50 px-4 py-2 rounded-xl border border-slate-100 font-medium text-slate-700">
                              Score: <span className="text-indigo-600 text-xl">{mathScore}</span>
                            </div>
                            <div className={`px-4 py-2 rounded-xl border font-bold text-xl ${mathTimeLeft <= 5 ? 'bg-rose-50 border-rose-200 text-rose-600 animate-pulse' : 'bg-indigo-50 border-indigo-100 text-indigo-600'}`}>
                              00:{mathTimeLeft.toString().padStart(2, '0')}
                            </div>
                          </div>
                          
                          <div className="text-center mb-8">
                            <h3 className="text-6xl font-bold text-slate-800 mb-4 tracking-wider">{mathQuestion}</h3>
                          </div>
                          
                          <form onSubmit={handleMathSubmit} className="flex flex-col items-center">
                            <input
                              type="number"
                              value={mathInput}
                              onChange={(e) => setMathInput(e.target.value)}
                              className="w-48 text-center p-4 text-3xl font-bold border-2 border-indigo-200 rounded-2xl focus:outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-50 transition-all"
                              placeholder="?"
                              autoFocus
                              autoComplete="off"
                            />
                            <p className="text-slate-400 text-sm mt-4">Press Enter to submit</p>
                          </form>
                        </div>
                      )}

                      {mathState === 'finished' && (
                        <div className="text-center animate-in zoom-in duration-500 py-8">
                          <h2 className="text-3xl font-bold text-slate-800 mb-2">Time's Up!</h2>
                          <p className="text-slate-500 mb-8">Here's how you did.</p>
                          
                          <div className="bg-indigo-50 p-8 rounded-3xl border border-indigo-100 mb-10 inline-block min-w-[200px]">
                            <p className="text-sm text-indigo-600 font-medium mb-2 uppercase tracking-wider">Final Score</p>
                            <p className="text-6xl font-black text-indigo-900">{mathScore}</p>
                          </div>

                          <div className="flex justify-center">
                            <button 
                              onClick={startMathGame}
                              className="px-8 py-3 bg-indigo-600 text-white rounded-xl font-medium shadow-sm hover:bg-indigo-700 transition-colors flex items-center justify-center space-x-2"
                            >
                              <RotateCcw size={18} />
                              <span>Play Again</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {activeGame === 'scramble' && (
                    <div className="w-full max-w-lg flex flex-col items-center">
                      {scrambleState === 'idle' && (
                        <div className="text-center">
                          <div className="w-20 h-20 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center mx-auto mb-6">
                            <span className="text-4xl">🔠</span>
                          </div>
                          <h2 className="text-2xl font-bold text-slate-800 mb-2">Word Scramble</h2>
                          <p className="text-slate-500 mb-8">Unscramble as many tech words as you can in 60 seconds.</p>
                          <button 
                            onClick={startScrambleGame}
                            className="px-8 py-3 bg-indigo-600 text-white rounded-xl font-medium shadow-sm hover:bg-indigo-700 transition-colors"
                          >
                            Start Game
                          </button>
                        </div>
                      )}

                      {scrambleState === 'playing' && (
                        <div className="w-full animate-in fade-in duration-300">
                          <div className="flex justify-between items-center mb-8">
                            <div className="bg-slate-50 px-4 py-2 rounded-xl border border-slate-100 font-medium text-slate-700">
                              Score: <span className="text-indigo-600 text-xl">{scrambleScore}</span>
                            </div>
                            <div className={`px-4 py-2 rounded-xl border font-bold text-xl ${scrambleTimeLeft <= 10 ? 'bg-rose-50 border-rose-200 text-rose-600 animate-pulse' : 'bg-indigo-50 border-indigo-100 text-indigo-600'}`}>
                              00:{scrambleTimeLeft.toString().padStart(2, '0')}
                            </div>
                          </div>
                          
                          <div className="text-center mb-8">
                            <h3 className="text-5xl font-bold text-slate-800 mb-4 tracking-[0.5em] uppercase">{scrambleScrambled}</h3>
                          </div>
                          
                          <form onSubmit={handleScrambleSubmit} className="flex flex-col items-center">
                            <input
                              type="text"
                              value={scrambleInput}
                              onChange={(e) => setScrambleInput(e.target.value)}
                              className="w-full max-w-xs text-center p-4 text-2xl font-bold border-2 border-indigo-200 rounded-2xl focus:outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-50 transition-all uppercase"
                              placeholder="Type word..."
                              autoFocus
                              autoComplete="off"
                            />
                            <p className="text-slate-400 text-sm mt-4">Press Enter to submit</p>
                          </form>
                        </div>
                      )}

                      {scrambleState === 'finished' && (
                        <div className="text-center animate-in zoom-in duration-500 py-8">
                          <h2 className="text-3xl font-bold text-slate-800 mb-2">Time's Up!</h2>
                          <p className="text-slate-500 mb-8">Here's how you did.</p>
                          
                          <div className="bg-indigo-50 p-8 rounded-3xl border border-indigo-100 mb-10 inline-block min-w-[200px]">
                            <p className="text-sm text-indigo-600 font-medium mb-2 uppercase tracking-wider">Words Unscrambled</p>
                            <p className="text-6xl font-black text-indigo-900">{scrambleScore}</p>
                          </div>

                          <div className="flex justify-center">
                            <button 
                              onClick={startScrambleGame}
                              className="px-8 py-3 bg-indigo-600 text-white rounded-xl font-medium shadow-sm hover:bg-indigo-700 transition-colors flex items-center justify-center space-x-2"
                            >
                              <RotateCcw size={18} />
                              <span>Play Again</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {activeGame === 'colormatch' && (
                    <div className="w-full max-w-lg flex flex-col items-center">
                      {colorMatchState === 'idle' && (
                        <div className="text-center">
                          <div className="w-20 h-20 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center mx-auto mb-6">
                            <span className="text-4xl">🎨</span>
                          </div>
                          <h2 className="text-2xl font-bold text-slate-800 mb-2">Color Match (Stroop Test)</h2>
                          <p className="text-slate-500 mb-8">Does the meaning of the word match the color of the text?</p>
                          <button 
                            onClick={startColorMatchGame}
                            className="px-8 py-3 bg-indigo-600 text-white rounded-xl font-medium shadow-sm hover:bg-indigo-700 transition-colors"
                          >
                            Start Game
                          </button>
                        </div>
                      )}

                      {colorMatchState === 'playing' && (
                        <div className="w-full animate-in fade-in duration-300">
                          <div className="flex justify-between items-center mb-8">
                            <div className="bg-slate-50 px-4 py-2 rounded-xl border border-slate-100 font-medium text-slate-700">
                              Score: <span className="text-indigo-600 text-xl">{colorMatchScore}</span>
                            </div>
                            <div className={`px-4 py-2 rounded-xl border font-bold text-xl ${colorMatchTimeLeft <= 5 ? 'bg-rose-50 border-rose-200 text-rose-600 animate-pulse' : 'bg-indigo-50 border-indigo-100 text-indigo-600'}`}>
                              00:{colorMatchTimeLeft.toString().padStart(2, '0')}
                            </div>
                          </div>
                          
                          <div className="text-center mb-12">
                            <h3 className={`text-7xl font-black tracking-wider uppercase ${colorMatchColorClass}`}>
                              {colorMatchWord}
                            </h3>
                          </div>
                          
                          <div className="flex justify-center space-x-4">
                            <button
                              onClick={() => handleColorMatchAnswer(true)}
                              className="px-8 py-4 bg-emerald-500 text-white rounded-2xl font-bold text-xl shadow-sm hover:bg-emerald-600 transition-transform hover:scale-105 active:scale-95 w-32"
                            >
                              YES
                            </button>
                            <button
                              onClick={() => handleColorMatchAnswer(false)}
                              className="px-8 py-4 bg-rose-500 text-white rounded-2xl font-bold text-xl shadow-sm hover:bg-rose-600 transition-transform hover:scale-105 active:scale-95 w-32"
                            >
                              NO
                            </button>
                          </div>
                        </div>
                      )}

                      {colorMatchState === 'finished' && (
                        <div className="text-center animate-in zoom-in duration-500 py-8">
                          <h2 className="text-3xl font-bold text-slate-800 mb-2">Time's Up!</h2>
                          <p className="text-slate-500 mb-8">Here's how you did.</p>
                          
                          <div className="bg-indigo-50 p-8 rounded-3xl border border-indigo-100 mb-10 inline-block min-w-[200px]">
                            <p className="text-sm text-indigo-600 font-medium mb-2 uppercase tracking-wider">Final Score</p>
                            <p className="text-6xl font-black text-indigo-900">{colorMatchScore}</p>
                          </div>

                          <div className="flex justify-center">
                            <button 
                              onClick={startColorMatchGame}
                              className="px-8 py-3 bg-indigo-600 text-white rounded-xl font-medium shadow-sm hover:bg-indigo-700 transition-colors flex items-center justify-center space-x-2"
                            >
                              <RotateCcw size={18} />
                              <span>Play Again</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {activeGame === 'ludo' && (
                    <div className="w-full h-full">
                      <LudoGame />
                    </div>
                  )}
                </div>
              </div>
            )}

          </div>
        </div>
      </main>
    </div>
  );
}

import React, { useState, useEffect } from 'react';
import { RotateCcw, Dices } from 'lucide-react';

type PlayerColor = 'red' | 'green' | 'yellow' | 'blue';
type TokenState = 'home' | 'active' | 'finished';

interface Token {
  id: number;
  pos: number; // -1 means home, 0-51 means main path, 52-56 means home path, 57 means finished
  state: TokenState;
}

const PATH = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  [0, 7], [0, 8],
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14], [8, 14],
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7], [14, 6],
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0], [6, 0]
];

const HOME_PATHS = {
  red: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  green: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  yellow: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
  blue: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]]
};

const SAFE_ZONES = [0, 8, 13, 21, 26, 34, 39, 47];

const START_POSITIONS = {
  red: 0,
  green: 13,
  yellow: 26,
  blue: 39
};

const HOME_CELLS = {
  red: [[2, 2], [2, 3], [3, 2], [3, 3]],
  green: [[2, 11], [2, 12], [3, 11], [3, 12]],
  yellow: [[11, 11], [11, 12], [12, 11], [12, 12]],
  blue: [[11, 2], [11, 3], [12, 2], [12, 3]]
};

const COLOR_MAP = {
  red: 'bg-red-500',
  green: 'bg-emerald-500',
  yellow: 'bg-yellow-400',
  blue: 'bg-blue-500'
};

const BORDER_MAP = {
  red: 'border-red-600',
  green: 'border-emerald-600',
  yellow: 'border-yellow-500',
  blue: 'border-blue-600'
};

const LudoGame = () => {
  const [players, setPlayers] = useState<Record<PlayerColor, Token[]>>({
    red: [0, 1, 2, 3].map(id => ({ id, pos: -1, state: 'home' })),
    green: [0, 1, 2, 3].map(id => ({ id, pos: -1, state: 'home' })),
    yellow: [0, 1, 2, 3].map(id => ({ id, pos: -1, state: 'home' })),
    blue: [0, 1, 2, 3].map(id => ({ id, pos: -1, state: 'home' }))
  });
  const [turn, setTurn] = useState<PlayerColor>('red');
  const [diceValue, setDiceValue] = useState<number | null>(null);
  const [diceRolled, setDiceRolled] = useState(false);
  const [winner, setWinner] = useState<PlayerColor | null>(null);
  const [message, setMessage] = useState("Red's turn to roll!");

  const nextTurn = (currentTurn: PlayerColor) => {
    const order: PlayerColor[] = ['red', 'green', 'yellow', 'blue'];
    const idx = order.indexOf(currentTurn);
    return order[(idx + 1) % 4];
  };

  const rollDice = () => {
    if (diceRolled || winner) return;
    const val = Math.floor(Math.random() * 6) + 1;
    setDiceValue(val);
    setDiceRolled(true);
    
    // Check if player has any valid moves
    const currentTokens = players[turn];
    let hasValidMove = false;
    
    for (const token of currentTokens) {
      if (token.state === 'home' && val === 6) hasValidMove = true;
      if (token.state === 'active') {
        const relativePos = getRelativePosition(turn, token.pos);
        if (relativePos + val <= 56) hasValidMove = true;
      }
    }
    
    if (!hasValidMove) {
      setMessage(`Rolled ${val}. No valid moves. Next player's turn.`);
      setTimeout(() => {
        setTurn(nextTurn(turn));
        setDiceValue(null);
        setDiceRolled(false);
        setMessage(`${nextTurn(turn)}'s turn to roll!`);
      }, 1500);
    } else {
      setMessage(`Rolled ${val}. Select a token to move.`);
    }
  };

  const getRelativePosition = (color: PlayerColor, absolutePos: number) => {
    if (absolutePos >= 52) return absolutePos; // Already in home path
    const startPos = START_POSITIONS[color];
    let relPos = absolutePos - startPos;
    if (relPos < 0) relPos += 52;
    return relPos;
  };

  const getAbsolutePosition = (color: PlayerColor, relativePos: number) => {
    if (relativePos >= 52) return relativePos; // Home path
    const startPos = START_POSITIONS[color];
    return (startPos + relativePos) % 52;
  };

  const moveToken = (color: PlayerColor, tokenId: number) => {
    if (color !== turn || !diceRolled || !diceValue || winner) return;
    
    const newPlayers = { ...players };
    const token = newPlayers[color].find(t => t.id === tokenId)!;
    
    if (token.state === 'home') {
      if (diceValue === 6) {
        token.state = 'active';
        token.pos = START_POSITIONS[color];
        setMessage(`${color} token entered the board! Roll again.`);
        setDiceRolled(false);
        setDiceValue(null);
        setPlayers(newPlayers);
        return;
      } else {
        return; // Invalid move
      }
    }
    
    if (token.state === 'active') {
      const relPos = getRelativePosition(color, token.pos);
      const newRelPos = relPos + diceValue;
      
      if (newRelPos > 57) return; // Invalid move (overshoots home)
      
      if (newRelPos === 57) {
        token.state = 'finished';
        token.pos = 57;
        setMessage(`${color} token reached home!`);
        
        // Check win condition
        if (newPlayers[color].every(t => t.state === 'finished')) {
          setWinner(color);
          setMessage(`${color} wins the game!`);
          setPlayers(newPlayers);
          return;
        }
        
        // Extra turn for reaching home
        setDiceRolled(false);
        setDiceValue(null);
        setPlayers(newPlayers);
        return;
      }
      
      // Normal move
      const newAbsPos = getAbsolutePosition(color, newRelPos);
      token.pos = newAbsPos;
      
      // Check for kills
      let killed = false;
      if (newRelPos < 52 && !SAFE_ZONES.includes(newAbsPos)) {
        const otherColors: PlayerColor[] = ['red', 'green', 'yellow', 'blue'].filter(c => c !== color) as PlayerColor[];
        for (const otherColor of otherColors) {
          for (const otherToken of newPlayers[otherColor]) {
            if (otherToken.state === 'active' && otherToken.pos === newAbsPos) {
              otherToken.state = 'home';
              otherToken.pos = -1;
              killed = true;
            }
          }
        }
      }
      
      setPlayers(newPlayers);
      
      if (killed || diceValue === 6) {
        setMessage(killed ? `Killed an opponent! Roll again.` : `Rolled a 6! Roll again.`);
        setDiceRolled(false);
        setDiceValue(null);
      } else {
        const next = nextTurn(turn);
        setTurn(next);
        setDiceRolled(false);
        setDiceValue(null);
        setMessage(`${next}'s turn to roll!`);
      }
    }
  };

  const resetGame = () => {
    setPlayers({
      red: [0, 1, 2, 3].map(id => ({ id, pos: -1, state: 'home' })),
      green: [0, 1, 2, 3].map(id => ({ id, pos: -1, state: 'home' })),
      yellow: [0, 1, 2, 3].map(id => ({ id, pos: -1, state: 'home' })),
      blue: [0, 1, 2, 3].map(id => ({ id, pos: -1, state: 'home' }))
    });
    setTurn('red');
    setDiceValue(null);
    setDiceRolled(false);
    setWinner(null);
    setMessage("Red's turn to roll!");
  };

  // Render helpers
  const renderGrid = () => {
    const grid = [];
    for (let row = 0; row < 15; row++) {
      for (let col = 0; col < 15; col++) {
        let cellClass = "border border-slate-200 bg-white relative";
        
        // Home areas
        if (row < 6 && col < 6) cellClass = "border border-red-200 bg-red-50 relative";
        else if (row < 6 && col > 8) cellClass = "border border-emerald-200 bg-emerald-50 relative";
        else if (row > 8 && col > 8) cellClass = "border border-yellow-200 bg-yellow-50 relative";
        else if (row > 8 && col < 6) cellClass = "border border-blue-200 bg-blue-50 relative";
        
        // Center
        else if (row >= 6 && row <= 8 && col >= 6 && col <= 8) {
          cellClass = "border border-slate-300 bg-slate-800 relative";
        }
        
        // Path coloring
        const pathIdx = PATH.findIndex(p => p[0] === row && p[1] === col);
        if (pathIdx !== -1) {
          if (SAFE_ZONES.includes(pathIdx)) cellClass += " bg-slate-200";
          if (pathIdx === START_POSITIONS.red) cellClass += " bg-red-100";
          if (pathIdx === START_POSITIONS.green) cellClass += " bg-emerald-100";
          if (pathIdx === START_POSITIONS.yellow) cellClass += " bg-yellow-100";
          if (pathIdx === START_POSITIONS.blue) cellClass += " bg-blue-100";
        }
        
        // Home paths
        if (row === 7 && col >= 1 && col <= 5) cellClass = "border border-red-200 bg-red-100 relative";
        if (col === 7 && row >= 1 && row <= 5) cellClass = "border border-emerald-200 bg-emerald-100 relative";
        if (row === 7 && col >= 9 && col <= 13) cellClass = "border border-yellow-200 bg-yellow-100 relative";
        if (col === 7 && row >= 9 && row <= 13) cellClass = "border border-blue-200 bg-blue-100 relative";

        grid.push(
          <div key={`${row}-${col}`} className={cellClass}>
            {renderTokensAt(row, col)}
          </div>
        );
      }
    }
    return grid;
  };

  const renderTokensAt = (row: number, col: number) => {
    const tokensHere: {color: PlayerColor, token: Token}[] = [];
    
    Object.entries(players).forEach(([color, tokens]) => {
      tokens.forEach(token => {
        if (token.state === 'home') {
          const homeCell = HOME_CELLS[color as PlayerColor][token.id];
          if (homeCell[0] === row && homeCell[1] === col) {
            tokensHere.push({ color: color as PlayerColor, token });
          }
        } else if (token.state === 'active') {
          if (token.pos < 52) {
            const pathCell = PATH[token.pos];
            if (pathCell[0] === row && pathCell[1] === col) {
              tokensHere.push({ color: color as PlayerColor, token });
            }
          } else if (token.pos >= 52 && token.pos <= 56) {
            const homePathCell = HOME_PATHS[color as PlayerColor][token.pos - 52];
            if (homePathCell[0] === row && homePathCell[1] === col) {
              tokensHere.push({ color: color as PlayerColor, token });
            }
          }
        }
      });
    });

    if (tokensHere.length === 0) return null;

    return (
      <div className="absolute inset-0 flex items-center justify-center flex-wrap p-0.5">
        {tokensHere.map((t, i) => (
          <div 
            key={`${t.color}-${t.token.id}`}
            onClick={() => moveToken(t.color, t.token.id)}
            className={`w-4 h-4 rounded-full border-2 shadow-sm cursor-pointer transform hover:scale-110 transition-transform ${COLOR_MAP[t.color]} ${BORDER_MAP[t.color]} ${tokensHere.length > 1 ? 'w-3 h-3 m-px' : ''} ${t.color === turn && diceRolled ? 'animate-pulse ring-2 ring-white' : ''}`}
            style={{ zIndex: 10 + i }}
          />
        ))}
      </div>
    );
  };

  return (
    <div className="flex flex-col items-center justify-center w-full max-w-2xl mx-auto p-4">
      <div className="flex justify-between items-center w-full mb-6">
        <div className={`px-6 py-3 rounded-xl border-2 font-bold text-lg shadow-sm ${COLOR_MAP[turn]} text-white ${BORDER_MAP[turn]}`}>
          {message}
        </div>
        <button 
          onClick={resetGame}
          className="px-4 py-2 bg-slate-100 text-slate-600 rounded-xl font-medium hover:bg-slate-200 transition-colors flex items-center space-x-2"
        >
          <RotateCcw size={18} />
          <span className="hidden sm:inline">Restart</span>
        </button>
      </div>

      <div className="bg-white p-2 sm:p-4 rounded-2xl shadow-md border border-slate-200 mb-8">
        <div 
          className="grid gap-0 border-2 border-slate-800 bg-slate-800"
          style={{ 
            gridTemplateColumns: 'repeat(15, minmax(0, 1fr))',
            width: 'min(90vw, 400px)',
            height: 'min(90vw, 400px)'
          }}
        >
          {renderGrid()}
        </div>
      </div>

      <div className="flex items-center space-x-6">
        <div className="flex flex-col items-center">
          <button
            onClick={rollDice}
            disabled={diceRolled || !!winner}
            className={`w-20 h-20 rounded-2xl shadow-lg flex items-center justify-center text-4xl font-bold transition-all ${
              diceRolled || winner
                ? 'bg-slate-100 text-slate-400 cursor-not-allowed' 
                : `${COLOR_MAP[turn]} text-white hover:scale-105 active:scale-95`
            }`}
          >
            {diceValue ? diceValue : <Dices size={32} />}
          </button>
          <p className="mt-3 text-slate-500 font-medium text-sm uppercase tracking-wider">Roll Dice</p>
        </div>
      </div>
    </div>
  );
};

export default LudoGame;

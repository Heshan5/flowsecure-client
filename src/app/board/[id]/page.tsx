'use client';

import { io, Socket } from 'socket.io-client';
import { useEffect, useState, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { api } from '../../../lib/api';

type Card = { id: string; title: string; description: string | null };
type Column = { id: string; title: string; cards: Card[] };
type BoardData = { id: string; name: string; inviteCode: string; columns: Column[] };

export default function BoardPage() {
  const params = useParams();
  const router = useRouter();
  const boardId = params.id as string;

  const [board, setBoard] = useState<BoardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [newColumnTitle, setNewColumnTitle] = useState('');
  
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('accessToken');
    if (!token || !boardId) {
      router.push('/login');
      return;
    }

    let isMounted = true;

    const fetchBoard = async () => {
      try {
        const res = await api.get(`/boards/${boardId}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        
        if (!isMounted) return;
        setBoard(res.data.board);
        setLoading(false);

        if (!socketRef.current) {
          // --- UPDATED LINE HERE ---
          socketRef.current = io(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000', { auth: { token } });
          // -------------------------
          
          socketRef.current.emit('joinBoard', boardId);

          socketRef.current.on('columnCreated', (newColumn) => {
            setBoard((prev) => {
              if (!prev) return null;
              const uniqueCols = [];
              const seenCols = new Set();
              for (const c of [...prev.columns, { ...newColumn, cards: [] }]) {
                if (!seenCols.has(c.id)) {
                  seenCols.add(c.id);
                  uniqueCols.push(c);
                }
              }
              return { ...prev, columns: uniqueCols };
            });
          });

          socketRef.current.on('columnDeleted', (columnId) => {
            setBoard((prev) => {
              if (!prev) return null;
              return { ...prev, columns: prev.columns.filter(c => c.id !== columnId) };
            });
          });

          socketRef.current.on('cardCreated', ({ columnId, card }) => {
            setBoard((prev) => {
              if (!prev) return null;
              return {
                ...prev,
                columns: prev.columns.map((col) => {
                  if (col.id === columnId) {
                    const uniqueCards = [];
                    const seenCards = new Set();
                    for (const c of [...col.cards, card]) {
                      if (!seenCards.has(c.id)) {
                        seenCards.add(c.id);
                        uniqueCards.push(c);
                      }
                    }
                    return { ...col, cards: uniqueCards };
                  }
                  return col;
                })
              };
            });
          });

          socketRef.current.on('cardDeleted', ({ columnId, cardId }) => {
            setBoard((prev) => {
              if (!prev) return null;
              return {
                ...prev,
                columns: prev.columns.map((col) => {
                  if (col.id === columnId) {
                    return { ...col, cards: col.cards.filter(c => c.id !== cardId) };
                  }
                  return col;
                })
              };
            });
          });
        }

      } catch (err: any) {
        if (!isMounted) return;
        setError(err.response?.data?.error || 'Failed to load board');
        setLoading(false);
      }
    };

    fetchBoard();

    return () => {
      isMounted = false;
      if (socketRef.current) {
        socketRef.current.off('columnCreated');
        socketRef.current.off('columnDeleted');
        socketRef.current.off('cardCreated');
        socketRef.current.off('cardDeleted');
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
  }, [boardId, router]);

  const handleAddColumn = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!newColumnTitle.trim()) return;
    const token = localStorage.getItem('accessToken');
    try {
      await api.post(`/boards/${boardId}/columns`, 
        { title: newColumnTitle },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setNewColumnTitle('');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to add column');
    }
  };

  const handleDeleteColumn = async (columnId: string) => {
    if (!confirm('Are you sure you want to delete this column and all its cards?')) return;
    const token = localStorage.getItem('accessToken');
    try {
      await api.delete(`/boards/${boardId}/columns/${columnId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to delete column');
    }
  };

  const handleAddCard = async (columnId: string, title: string) => {
    if (!title.trim()) return;
    const token = localStorage.getItem('accessToken');
    try {
      await api.post(`/boards/columns/${columnId}/cards`, 
        { title },
        { headers: { Authorization: `Bearer ${token}` } }
      );
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to add card');
    }
  };

  const handleDeleteCard = async (columnId: string, cardId: string) => {
    const token = localStorage.getItem('accessToken');
    try {
      await api.delete(`/boards/columns/${columnId}/cards/${cardId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to delete card');
    }
  };

  if (loading) return <div className="min-h-screen bg-gray-900 text-white flex items-center justify-center">Loading board...</div>;
  if (!board) return <div className="min-h-screen bg-gray-900 text-white flex items-center justify-center text-red-400">{error || 'Board not found'}</div>;

  const uniqueColumns = Array.from(new Map(board.columns.map(col => [col.id, col])).values()).map(col => ({
    ...col,
    cards: Array.from(new Map(col.cards.map(card => [card.id, card])).values())
  }));

  return (
    <div className="min-h-screen bg-gray-900 text-white flex flex-col">
      <header className="bg-gray-800 p-4 border-b border-gray-700 flex justify-between items-center shadow-md">
        <div>
          <h1 className="text-2xl font-bold">{board.name}</h1>
          <p className="text-sm text-gray-400">Invite Code: <span className="bg-gray-700 px-2 py-0.5 rounded text-white">{board.inviteCode}</span></p>
        </div>
        <button onClick={() => router.push('/dashboard')} className="text-gray-400 hover:text-white transition">
          Back to Dashboard
        </button>
      </header>

      {error && <div className="bg-red-500/10 text-red-400 p-2 text-center text-sm">{error}</div>}

      <main className="flex-1 overflow-x-auto p-6 flex gap-6 items-start">
        {uniqueColumns.map((column) => (
          <div key={column.id} className="bg-gray-800 w-80 flex-shrink-0 rounded-xl flex flex-col max-h-full shadow-lg border border-gray-700">
            
            {/* Column Header */}
            <div className="p-4 border-b border-gray-700 flex justify-between items-center group">
              <h2 className="font-bold text-lg">{column.title}</h2>
              <button 
                onClick={() => handleDeleteColumn(column.id)}
                className="text-gray-500 hover:text-red-500 opacity-0 group-hover:opacity-100 transition font-bold text-xl"
                title="Delete Column"
              >
                ×
              </button>
            </div>
            
            <div className="p-3 flex-1 overflow-y-auto space-y-3">
              {column.cards.map((card) => (
                <div key={card.id} className="bg-gray-700 p-3 rounded-lg shadow border border-gray-600 flex justify-between items-start group">
                  <h3 className="font-semibold text-sm pt-0.5">{card.title}</h3>
                  <button 
                    onClick={() => handleDeleteCard(column.id, card.id)}
                    className="text-gray-400 hover:text-red-400 opacity-0 group-hover:opacity-100 transition font-bold ml-2 leading-none"
                    title="Delete Card"
                  >
                    ×
                  </button>
                </div>
              ))}
              
              <form onSubmit={(e) => {
                e.preventDefault();
                const form = e.target as HTMLFormElement;
                const input = form.elements.namedItem('cardTitle') as HTMLInputElement;
                handleAddCard(column.id, input.value);
                form.reset();
              }}>
                <input 
                  name="cardTitle"
                  type="text" 
                  placeholder="+ Add a card"
                  className="w-full bg-gray-900/50 p-2 text-sm rounded border border-transparent hover:border-gray-600 focus:border-blue-500 focus:bg-gray-900 outline-none transition"
                />
              </form>
            </div>
          </div>
        ))}

        <div className="w-80 flex-shrink-0">
          <form onSubmit={handleAddColumn} className="bg-gray-800 p-4 rounded-xl shadow-lg border border-gray-700">
            <input 
              type="text" 
              value={newColumnTitle}
              onChange={(e) => setNewColumnTitle(e.target.value)}
              placeholder="+ Add a new column"
              className="w-full bg-gray-700 p-2.5 rounded-lg border border-gray-600 focus:border-blue-500 outline-none transition text-sm"
            />
          </form>
        </div>
      </main>
    </div>
  );
}
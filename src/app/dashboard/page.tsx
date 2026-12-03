'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';

type Board = {
  id: string;
  name: string;
  inviteCode: string;
  _count: { members: number };
};

export default function Dashboard() {
  const router = useRouter();
  const [boards, setBoards] = useState<Board[]>([]);
  const [newBoardName, setNewBoardName] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const token = localStorage.getItem('accessToken');
    if (!token) {
      router.push('/login');
      return;
    }

    const fetchBoards = async () => {
      try {
        const res = await api.get('/boards', {
          headers: { Authorization: `Bearer ${token}` }
        });
        setBoards(res.data.boards);
      } catch (err: any) {
        setError('Failed to load boards. Please log in again.');
        localStorage.removeItem('accessToken');
        router.push('/login');
      } finally {
        setLoading(false);
      }
    };

    fetchBoards();
  }, [router]);

  const handleCreateBoard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBoardName.trim()) return;

    const token = localStorage.getItem('accessToken');

    try {
      const res = await api.post('/boards', 
        { name: newBoardName },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      
      setBoards([...boards, { ...res.data.board, _count: { members: 1 } }]);
      setNewBoardName('');
    } catch (err) {
      setError('Failed to create board');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('accessToken');
    router.push('/login');
  };

  if (loading) return <div className="min-h-screen bg-gray-900 text-white flex items-center justify-center">Loading...</div>;

  return (
    <div className="min-h-screen bg-gray-900 text-white p-8">
      <div className="max-w-4xl mx-auto">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold">Your Boards</h1>
          <button onClick={handleLogout} className="text-gray-400 hover:text-white transition">
            Log Out
          </button>
        </div>

        {error && <div className="bg-red-500/10 text-red-400 p-3 rounded mb-4">{error}</div>}

        <form onSubmit={handleCreateBoard} className="mb-8 flex gap-4">
          <input 
            type="text" 
            value={newBoardName}
            onChange={(e) => setNewBoardName(e.target.value)}
            placeholder="New board name..."
            className="flex-1 p-2.5 rounded-lg bg-gray-800 border border-gray-700 focus:border-blue-500 outline-none transition"
          />
          <button 
            type="submit"
            className="bg-blue-600 hover:bg-blue-500 px-6 py-2.5 rounded-lg font-semibold transition"
          >
            Create Board
          </button>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {boards.map((board) => (
            <div 
              key={board.id}
              onClick={() => router.push(`/board/${board.id}`)}
              className="bg-gray-800 p-6 rounded-xl border border-gray-700 hover:border-blue-500 cursor-pointer transition shadow-lg"
            >
              <h2 className="text-xl font-bold mb-2">{board.name}</h2>
              <p className="text-gray-400 text-sm mb-4">{board._count.members} Member(s)</p>
              <div className="text-xs bg-gray-700 inline-block px-2 py-1 rounded text-gray-300">
                Invite Code: {board.inviteCode}
              </div>
            </div>
          ))}
          
          {boards.length === 0 && (
            <div className="col-span-full text-center text-gray-500 py-12">
              You don't have any boards yet. Create one above!
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
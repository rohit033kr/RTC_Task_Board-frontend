// src/pages/DashboardPage.jsx
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";

export default function DashboardPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [workspaces, setWorkspaces] = useState([]);
  const [selectedWorkspace, setSelectedWorkspace] = useState(null);
  const [boards, setBoards] = useState([]);

  const [loading, setLoading] = useState(true);
  const [boardsLoading, setBoardsLoading] = useState(false);
  const [error, setError] = useState("");

  const [newWorkspaceName, setNewWorkspaceName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [newBoardTitle, setNewBoardTitle] = useState("");
  const [showJoinForm, setShowJoinForm] = useState(false);

  const loadWorkspaces = async () => {
    setError("");
    try {
      const { data } = await api.get("/workspaces");
      setWorkspaces(data);
      // Keep the current selection if it still exists, otherwise pick the first one
      if (data.length > 0) {
        const stillExists = data.find((w) => w._id === selectedWorkspace?._id);
        setSelectedWorkspace(stillExists || data[0]);
      } else {
        setSelectedWorkspace(null);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load workspaces");
    } finally {
      setLoading(false);
    }
  };

  const loadBoards = async (workspaceId) => {
    setBoardsLoading(true);
    try {
      const { data } = await api.get(`/boards/workspace/${workspaceId}`);
      setBoards(data);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load boards");
    } finally {
      setBoardsLoading(false);
    }
  };

  useEffect(() => {
    loadWorkspaces();
  }, []);

  useEffect(() => {
    if (selectedWorkspace) {
      loadBoards(selectedWorkspace._id);
    } else {
      setBoards([]);
    }
  }, [selectedWorkspace?._id]);

  const handleCreateWorkspace = async (e) => {
    e.preventDefault();
    if (!newWorkspaceName.trim()) return;
    try {
      await api.post("/workspaces", { name: newWorkspaceName });
      setNewWorkspaceName("");
      loadWorkspaces();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to create workspace");
    }
  };

  const handleJoinWorkspace = async (e) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    try {
      await api.post("/workspaces/join", { inviteCode });
      setInviteCode("");
      setShowJoinForm(false);
      loadWorkspaces();
    } catch (err) {
      setError(err.response?.data?.message || "Invalid invite code");
    }
  };

  const handleCreateBoard = async (e) => {
    e.preventDefault();
    if (!newBoardTitle.trim() || !selectedWorkspace) return;
    try {
      await api.post("/boards", { title: newBoardTitle, workspaceId: selectedWorkspace._id });
      setNewBoardTitle("");
      loadBoards(selectedWorkspace._id);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to create board");
    }
  };

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  if (loading) return <div className="p-8 text-gray-500">Loading your workspaces...</div>;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top bar */}
      <div className="bg-white border-b border-slate-200 px-6 py-4 flex justify-between items-center">
        <h1 className="text-lg font-semibold text-slate-800">Kanban Dashboard</h1>
        <div className="flex items-center gap-4">
          <span className="text-sm text-slate-500">{user?.name}</span>
          <button
            onClick={handleLogout}
            className="text-sm text-slate-600 border border-slate-300 rounded-md px-3 py-1.5 hover:bg-slate-100"
          >
            Log out
          </button>
        </div>
      </div>

      {error && (
        <div className="mx-6 mt-4 text-sm text-red-600 bg-red-50 border border-red-200 rounded-md p-3">
          {error}
        </div>
      )}

      <div className="flex gap-6 p-6">
        {/* Sidebar: workspaces */}
        <div className="w-64 shrink-0">
          <h2 className="text-sm font-semibold text-slate-500 uppercase mb-2">Workspaces</h2>

          <div className="flex flex-col gap-1 mb-4">
            {workspaces.map((ws) => (
              <button
                key={ws._id}
                onClick={() => setSelectedWorkspace(ws)}
                className={`text-left px-3 py-2 rounded-md text-sm ${
                  selectedWorkspace?._id === ws._id
                    ? "bg-slate-800 text-white"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                {ws.name}
              </button>
            ))}
            {workspaces.length === 0 && (
              <p className="text-sm text-slate-400">No workspaces yet — create one below.</p>
            )}
          </div>

          <form onSubmit={handleCreateWorkspace} className="flex flex-col gap-2 mb-3">
            <input
              value={newWorkspaceName}
              onChange={(e) => setNewWorkspaceName(e.target.value)}
              placeholder="New workspace name"
              className="border border-slate-300 rounded-md p-2 text-sm outline-none focus:border-slate-500"
            />
            <button
              type="submit"
              className="bg-slate-800 text-white rounded-md py-1.5 text-sm font-medium hover:bg-slate-700"
            >
              Create workspace
            </button>
          </form>

          {!showJoinForm ? (
            <button
              onClick={() => setShowJoinForm(true)}
              className="text-sm text-slate-500 underline"
            >
              Have an invite code?
            </button>
          ) : (
            <form onSubmit={handleJoinWorkspace} className="flex flex-col gap-2">
              <input
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                placeholder="Invite code"
                className="border border-slate-300 rounded-md p-2 text-sm outline-none focus:border-slate-500"
              />
              <button
                type="submit"
                className="bg-slate-100 text-slate-800 rounded-md py-1.5 text-sm font-medium hover:bg-slate-200"
              >
                Join workspace
              </button>
            </form>
          )}
        </div>

        {/* Main: boards in the selected workspace */}
        <div className="flex-1">
          {!selectedWorkspace ? (
            <p className="text-slate-400">Select or create a workspace to see its boards.</p>
          ) : (
            <>
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-lg font-semibold text-slate-800">{selectedWorkspace.name}</h2>
                <span className="text-xs text-slate-400 font-mono">
                  Invite code: {selectedWorkspace.inviteCode}
                </span>
              </div>

              {boardsLoading ? (
                <p className="text-slate-400 text-sm">Loading boards...</p>
              ) : (
                <div className="grid grid-cols-3 gap-4 mb-4">
                  {boards.map((board) => (
                    <button
                      key={board._id}
                      onClick={() => navigate(`/board/${board._id}`)}
                      className="bg-white border border-slate-200 rounded-lg p-4 text-left hover:shadow-md hover:border-slate-300 transition"
                    >
                      <p className="font-medium text-slate-800">{board.title}</p>
                      <p className="text-xs text-slate-400 mt-1">
                        Created {new Date(board.createdAt).toLocaleDateString()}
                      </p>
                    </button>
                  ))}
                  {boards.length === 0 && (
                    <p className="text-sm text-slate-400 col-span-3">
                      No boards yet in this workspace — create one below.
                    </p>
                  )}
                </div>
              )}

              <form onSubmit={handleCreateBoard} className="flex gap-2 max-w-md">
                <input
                  value={newBoardTitle}
                  onChange={(e) => setNewBoardTitle(e.target.value)}
                  placeholder="New board title"
                  className="flex-1 border border-slate-300 rounded-md p-2 text-sm outline-none focus:border-slate-500"
                />
                <button
                  type="submit"
                  className="bg-slate-800 text-white rounded-md px-4 text-sm font-medium hover:bg-slate-700"
                >
                  Create board
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
import { useState } from "react";
import api from "../api/axios";

export default function CardModal({ card, onClose }) {
  const [commentText, setCommentText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const comments = card.comments || [];

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setSubmitting(true);
    setError("");
    try {
      await api.post(`/cards/${card._id}/comments`, { text: commentText });
      setCommentText("");
    } catch (err) {
      setError(err.response?.data?.message || "Failed to add comment");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-start p-5 border-b border-slate-100">
          <h2 className="text-lg font-semibold text-slate-800 pr-4">{card.title}</h2>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 text-xl leading-none"
            aria-label="Close"
          >
            ×
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4">
          {card.description && (
            <p className="text-sm text-slate-600 whitespace-pre-wrap">{card.description}</p>
          )}

          <div>
            <h3 className="text-xs font-semibold text-slate-500 uppercase mb-2">
              Comments ({comments.length})
            </h3>

            <div className="flex flex-col gap-3">
              {comments.length === 0 && (
                <p className="text-sm text-slate-400">No comments yet.</p>
              )}
              {comments.map((c) => (
                <div key={c._id} className="bg-slate-50 rounded-lg p-3">
                  <div className="flex justify-between items-baseline mb-1">
                    <span className="text-sm font-medium text-slate-700">
                      {c.user?.name || "Unknown user"}
                    </span>
                    <span className="text-xs text-slate-400">
                      {new Date(c.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600">{c.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <form onSubmit={handleAddComment} className="border-t border-slate-100 p-4 flex gap-2">
          <input
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Write a comment..."
            className="flex-1 border border-slate-300 rounded-md p-2 text-sm outline-none focus:border-slate-500"
          />
          <button
            type="submit"
            disabled={submitting}
            className="bg-slate-800 text-white rounded-md px-4 text-sm font-medium hover:bg-slate-700 disabled:opacity-50"
          >
            Post
          </button>
        </form>

        {error && <p className="text-xs text-red-600 px-4 pb-3">{error}</p>}
      </div>
    </div>
  );
}
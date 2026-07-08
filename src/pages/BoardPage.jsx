import { useEffect, useState, useRef } from "react";
import { useParams, Link } from "react-router-dom";
import {
  DndContext,
  closestCorners,
  PointerSensor,
  useSensor,
  useSensors,
  DragOverlay,
  useDroppable,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
  arrayMove,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import api from "../api/axios";
import { connectSocket } from "../socket";
import CardModal from "../components/CardModal";

export default function BoardPage() {
  const { boardId } = useParams();
  const [lists, setLists] = useState([]);
  const [cards, setCards] = useState([]);
  const [activeUsers, setActiveUsers] = useState([]); // presence: who else is viewing
  const [newListTitle, setNewListTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeCard, setActiveCard] = useState(null); // card currently being dragged
  const [selectedCard, setSelectedCard] = useState(null); // card open in the detail modal

  const socketRef = useRef(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    })
  );

  const loadBoard = async () => {
    setError("");
    try {
      const [listsRes, cardsRes] = await Promise.all([
        api.get(`/lists/board/${boardId}`),
        api.get(`/cards/board/${boardId}`),
      ]);
      setLists(listsRes.data);
      setCards(cardsRes.data);
    } catch (err) {
      console.error("Failed to load board:", err);
      setError(err.response?.data?.message || err.message || "Failed to load board");
    } finally {
      setLoading(false);
    }
  };

  // --- Initial REST load ---
  useEffect(() => {
    loadBoard();
  }, [boardId]);

  // --- Socket connection + event wiring ---
  useEffect(() => {
    const socket = connectSocket();
    socketRef.current = socket;

    const joinRoom = () => {
      socket.emit("join_board", boardId, (response) => {
        if (!response?.ok) {
          setError(response?.message || "Failed to join live board session");
        }
      });
    };

    // Rejoin (and re-sync via REST) whenever the socket reconnects -- a dropped
    // connection means we may have missed events while offline, so a fresh
    // REST fetch is the safest way to guarantee we're not showing stale data.
    socket.on("connect", () => {
      joinRoom();
      loadBoard();
    });

    socket.on("card_created", (card) => {
      setCards((prev) => (prev.some((c) => c._id === card._id) ? prev : [...prev, card]));
    });

    socket.on("card_updated", (card) => {
      setCards((prev) => prev.map((c) => (c._id === card._id ? card : c)));
    });

    socket.on("card_deleted", ({ _id }) => {
      setCards((prev) => prev.filter((c) => c._id !== _id));
    });

    socket.on("cards_reordered", (updatedCards) => {
      setCards(updatedCards); // server sends the full, authoritative post-reorder list
    });

    socket.on("comment_added", ({ cardId, comments }) => {
      setCards((prev) => prev.map((c) => (c._id === cardId ? { ...c, comments } : c)));
    });

    socket.on("list_created", (list) => {
      setLists((prev) => (prev.some((l) => l._id === list._id) ? prev : [...prev, list]));
    });

    socket.on("list_updated", (list) => {
      setLists((prev) => prev.map((l) => (l._id === list._id ? list : l)));
    });

    socket.on("list_deleted", ({ _id }) => {
      setLists((prev) => prev.filter((l) => l._id !== _id));
    });

    socket.on("user_joined", (user) => {
      setActiveUsers((prev) => (prev.some((u) => u.id === user.id) ? prev : [...prev, user]));
    });

    socket.on("user_left", ({ id }) => {
      setActiveUsers((prev) => prev.filter((u) => u.id !== id));
    });

    // Connect last, after every listener above is already registered --
    // otherwise a fast server response to "connect" could fire before
    // our handlers exist.
    if (!socket.connected) {
      socket.connect();
    } else {
      joinRoom();
    }

    return () => {
      socket.emit("leave_board", boardId);
      socket.off("connect");
      socket.off("card_created");
      socket.off("card_updated");
      socket.off("card_deleted");
      socket.off("cards_reordered");
      socket.off("comment_added");
      socket.off("list_created");
      socket.off("list_updated");
      socket.off("list_deleted");
      socket.off("user_joined");
      socket.off("user_left");
    };
  }, [boardId]);

  const handleCreateList = async (e) => {
    e.preventDefault();
    if (!newListTitle.trim()) return;
    try {
      await api.post("/lists", { title: newListTitle, boardId });
      setNewListTitle("");
      // No local state update here -- the "list_created" socket event does it,
      // including for us, since the server broadcasts to the whole room.
    } catch (err) {
      setError(err.response?.data?.message || "Failed to create list");
    }
  };

  const handleCreateCard = async (listId, title) => {
    if (!title.trim()) return;
    try {
      await api.post("/cards", { title, listId });
    } catch (err) {
      setError(err.response?.data?.message || "Failed to create card");
    }
  };

  const findContainerId = (id) => {
    const card = cards.find((c) => c._id === id);
    if (card) return card.list;
    const list = lists.find((l) => l._id === id);
    if (list) return list._id;
    return null;
  };

  const handleDragStart = (event) => {
    const card = cards.find((c) => c._id === event.active.id);
    setActiveCard(card || null);
  };

  const handleDragOver = (event) => {
    const { active, over } = event;
    if (!over) return;

    const activeContainer = findContainerId(active.id);
    const overContainer = findContainerId(over.id);

    if (!activeContainer || !overContainer || activeContainer === overContainer) return;

    setCards((prev) => {
      const activeIndex = prev.findIndex((c) => c._id === active.id);
      if (activeIndex === -1) return prev;
      const updated = [...prev];
      updated[activeIndex] = { ...updated[activeIndex], list: overContainer };
      return updated;
    });
  };

  const handleDragEnd = async (event) => {
    const { active, over } = event;
    console.log("DRAG END — active:", active?.id, "over:", over?.id ?? "NULL");
    setActiveCard(null);
    if (!over) { 
      console.log("Bailing out: over is null");
      return;
    }
    const overContainer = findContainerId(over.id);
    if (!overContainer) {
      console.log("Bailing out: overContainer not found for over.id:", over.id); // ← TEMP DEBUG
      return;

    }

    let updatesToSend = null;

    setCards((prevCards) => {
      const destCards = prevCards
        .filter((c) => c.list === overContainer)
        .sort((a, b) => a.order - b.order);

      const oldIndex = destCards.findIndex((c) => c._id === active.id);
      const overIsCard = prevCards.some((c) => c._id === over.id);
      const newIndex = overIsCard
        ? destCards.findIndex((c) => c._id === over.id)
        : destCards.length - 1;

      const reordered =
        oldIndex !== -1 && newIndex !== -1 ? arrayMove(destCards, oldIndex, newIndex) : destCards;

      updatesToSend = reordered.map((c, index) => ({
        _id: c._id,
        list: overContainer,
        order: index,
      }));

      const otherCards = prevCards.filter((c) => c.list !== overContainer);
      return [...otherCards, ...reordered.map((c, i) => ({ ...c, order: i, list: overContainer }))];
    });

    if (updatesToSend) {
      console.log("Sending reorder request:", updatesToSend); 
      try {
        await api.put("/cards/reorder", { updates: updatesToSend, boardId });
        // No need to setCards here -- the "cards_reordered" socket event
        // will deliver the authoritative post-save state, including to us.
      } catch (err) {
        console.error("Reorder failed:", err);
        setError(err.response?.data?.message || "Failed to save new order");
        loadBoard(); // roll back to server truth on failure
      }
    }else {
      console.log("updatesToSend was null/empty -- request never sent"); 
    }
  };

  if (loading) return <div className="p-8 text-gray-500">Loading board...</div>;

  if (error) {
    return (
      <div className="p-8">
        <div className="text-red-600 bg-red-50 border border-red-200 rounded-md p-4 max-w-md">
          <p className="font-medium mb-1">Something went wrong</p>
          <p className="text-sm">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="bg-white border-b border-slate-200 px-6 py-3 flex justify-between items-center">
        <Link
          to="/dashboard"
          className="text-sm text-slate-500 hover:text-slate-800 inline-flex items-center gap-1"
        >
          ← Back to dashboard
        </Link>

        {activeUsers.length > 0 && (
          <div className="flex items-center gap-1">
            <span className="text-xs text-slate-400 mr-1">Also viewing:</span>
            {activeUsers.map((u) => (
              <span
                key={u.id}
                title={u.name}
                className="w-7 h-7 rounded-full bg-slate-700 text-white text-xs flex items-center justify-center"
              >
                {u.name?.[0]?.toUpperCase() || "?"}
              </span>
            ))}
          </div>
        )}
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
      >
        <div className="flex gap-4 p-6 overflow-x-auto">
          {lists.map((list) => (
            <ListColumn
              key={list._id}
              list={list}
              cards={cards.filter((c) => c.list === list._id).sort((a, b) => a.order - b.order)}
              onCreateCard={(title) => handleCreateCard(list._id, title)}
              onCardClick={setSelectedCard}
            />
          ))}

          <form onSubmit={handleCreateList} className="w-72 shrink-0">
            <input
              value={newListTitle}
              onChange={(e) => setNewListTitle(e.target.value)}
              placeholder="+ Add a list"
              className="w-full bg-white/60 border border-dashed border-slate-300 rounded-lg p-3 text-sm outline-none focus:border-slate-400"
            />
          </form>
        </div>

        <DragOverlay>
          {activeCard ? (
            <div className="bg-white rounded-md shadow-lg p-3 text-sm text-slate-800 w-64 rotate-2">
              {activeCard.title}
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {selectedCard && (
        <CardModal
          card={cards.find((c) => c._id === selectedCard._id) || selectedCard}
          onClose={() => setSelectedCard(null)}
        />
      )}
    </div>
  );
}

function ListColumn({ list, cards, onCreateCard, onCardClick }) {
  const { setNodeRef } = useDroppable({ id: list._id });

  return (
    <div
      ref={setNodeRef}
      className="bg-slate-100 rounded-lg p-3 w-72 shrink-0 flex flex-col min-h-[70vh]"
    >
      <h3 className="font-semibold text-slate-700 mb-3">{list.title}</h3>

      <SortableContext items={cards.map((c) => c._id)} strategy={verticalListSortingStrategy}>
        <div className="flex flex-col gap-2 mb-3 min-h-[120px] flex-1">
          {cards.map((card) => (
            <SortableCard key={card._id} card={card} onClick={() => onCardClick(card)} />
          ))}
        </div>
      </SortableContext>

      <CardForm onSubmit={onCreateCard} />
    </div>
  );
}

function SortableCard({ card, onClick }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card._id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={onClick}
      className="bg-white rounded-md shadow-sm p-3 text-sm text-slate-800 cursor-grab active:cursor-grabbing"
    >
      {card.title}
      {card.comments?.length > 0 && (
        <span className="text-xs text-slate-400 mt-1 block">💬 {card.comments.length}</span>
      )}
    </div>
  );
}

function CardForm({ onSubmit }) {
  const [title, setTitle] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit(title);
    setTitle("");
  };

  return (
    <form onSubmit={handleSubmit}>
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="+ Add a card"
        className="w-full text-sm bg-white/40 rounded-md p-2 outline-none focus:bg-white"
      />
    </form>
  );
}
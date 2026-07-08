// src/socket.js
import { io } from "socket.io-client";

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:5000";
let socket = null;

// Singleton pattern: one socket connection for the whole app, not one per
// component. Re-using the same socket across page navigations avoids
// piling up duplicate connections every time BoardPage mounts.
export function getSocket() {
  if (!socket) {
    socket = io(SOCKET_URL, {
      autoConnect: false, // we connect manually, once we actually have a token
    });
  }
  return socket;
}

export function connectSocket() {
  const s = getSocket();
  // Refresh the token on every connect call in case the user logged in
  // *after* this module was first loaded.
  s.auth = { token: localStorage.getItem("token") };
  if (!s.connected) s.connect();
  return s;
}

export function disconnectSocket() {
  if (socket && socket.connected) {
    socket.disconnect();
  }
}
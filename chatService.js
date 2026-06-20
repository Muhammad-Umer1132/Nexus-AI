// src/services/chatService.js
// All Firestore operations for chat sessions and messages

import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  getDoc,
  query,
  where,
  serverTimestamp,
  onSnapshot,
} from 'firebase/firestore'
import { db } from '../firebase/config'

function toMillis(value) {
  if (!value) return 0
  if (typeof value.toMillis === 'function') return value.toMillis()
  if (typeof value.toDate === 'function') return value.toDate().getTime()
  return new Date(value).getTime() || 0
}

function sortSessionsNewestFirst(sessions) {
  return [...sessions].sort((a, b) =>
    toMillis(b.updatedAt || b.createdAt) - toMillis(a.updatedAt || a.createdAt)
  )
}

function sortMessagesOldestFirst(messages) {
  return [...messages].sort((a, b) => toMillis(a.timestamp) - toMillis(b.timestamp))
}

// ─── Chat Sessions ────────────────────────────────────────────

/**
 * Create a new chat session for a user
 */
export async function createChatSession(userId, title = 'New Chat') {
  const ref = await addDoc(collection(db, 'chatSessions'), {
    userId,
    title,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    messageCount: 0,
  })
  return ref.id
}

/**
 * Update chat session title
 */
export async function updateChatTitle(sessionId, title) {
  await updateDoc(doc(db, 'chatSessions', sessionId), {
    title,
    updatedAt: serverTimestamp(),
  })
}

/**
 * Delete a chat session and all its messages
 */
export async function deleteChatSession(sessionId) {
  // Delete all messages in session
  const msgsQuery = query(collection(db, 'messages'), where('sessionId', '==', sessionId))
  const msgs = await getDocs(msgsQuery)
  const delPromises = msgs.docs.map(d => deleteDoc(d.ref))
  await Promise.all(delPromises)
  // Delete session
  await deleteDoc(doc(db, 'chatSessions', sessionId))
}

/**
 * Get all chat sessions for a user (realtime listener)
 */
export function subscribeToChatSessions(userId, callback, onError) {
  const q = query(
    collection(db, 'chatSessions'),
    where('userId', '==', userId)
  )
  return onSnapshot(q, snapshot => {
    const sessions = snapshot.docs.map(d => ({ id: d.id, ...d.data() }))
    callback(sortSessionsNewestFirst(sessions))
  }, error => {
    console.error('Chat sessions listener failed:', error)
    onError?.(error)
  })
}

// ─── Messages ─────────────────────────────────────────────────

/**
 * Add a message to a chat session
 */
export async function addMessage(sessionId, role, content) {
  const ref = await addDoc(collection(db, 'messages'), {
    sessionId,
    role,       // 'user' | 'assistant'
    content,
    timestamp: serverTimestamp(),
  })

  // Update session's updatedAt and messageCount
  const sessionRef = doc(db, 'chatSessions', sessionId)
  const sessionSnap = await getDoc(sessionRef)
  if (sessionSnap.exists()) {
    await updateDoc(sessionRef, {
      updatedAt: serverTimestamp(),
      messageCount: (sessionSnap.data().messageCount || 0) + 1,
    })
  }

  return ref.id
}

/**
 * Get all messages for a session (realtime listener)
 */
export function subscribeToMessages(sessionId, callback, onError) {
  const q = query(
    collection(db, 'messages'),
    where('sessionId', '==', sessionId)
  )
  return onSnapshot(q, snapshot => {
    const messages = snapshot.docs.map(d => ({ id: d.id, ...d.data() }))
    callback(sortMessagesOldestFirst(messages))
  }, error => {
    console.error('Messages listener failed:', error)
    onError?.(error)
  })
}

/**
 * Get messages once (for context building)
 */
export async function getMessages(sessionId) {
  const q = query(
    collection(db, 'messages'),
    where('sessionId', '==', sessionId)
  )
  const snap = await getDocs(q)
  return sortMessagesOldestFirst(snap.docs.map(d => ({ id: d.id, ...d.data() })))
}

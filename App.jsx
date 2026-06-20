// src/App.jsx
import { Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './hooks/useAuth'
import AuthPage from './components/auth/AuthPage'
import ChatInterface from './components/chat/ChatInterface'
import { Toaster } from 'react-hot-toast'

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <LoadingScreen />
  if (!user) return <Navigate to="/auth" replace />
  return children
}

function PublicRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <LoadingScreen />
  if (user) return <Navigate to="/chat" replace />
  return children
}

function LoadingScreen() {
  return (
    <div style={{
      width: '100%', height: '100vh',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: '#020817', flexDirection: 'column', gap: '16px',
    }}>
      <div style={{
        width: '52px', height: '52px', borderRadius: '14px',
        background: 'linear-gradient(135deg, #00d4ff, #7b2fff)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        animation: 'pulse-glow 1.5s ease infinite',
        boxShadow: '0 0 24px rgba(0,212,255,0.4)',
      }}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
          <path d="M13 2L4.5 13.5H12L11 22L19.5 10.5H12L13 2Z" fill="white" />
        </svg>
      </div>
      <p style={{ color: '#4a6277', fontSize: '13px', fontFamily: 'Inter, sans-serif' }}>
        Initializing NexusAI...
      </p>
    </div>
  )
}

function AppRoutes() {
  return (
    <>
      <Routes>
        <Route path="/" element={<Navigate to="/auth" replace />} />
        <Route
          path="/auth"
          element={<PublicRoute><AuthPage /></PublicRoute>}
        />
        <Route
          path="/chat"
          element={<ProtectedRoute><ChatInterface /></ProtectedRoute>}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: 'rgba(6,15,30,0.95)',
            color: '#e8f4fd',
            border: '1px solid rgba(0,212,255,0.2)',
            backdropFilter: 'blur(20px)',
            fontFamily: 'Inter, sans-serif',
            fontSize: '13px',
          },
          success: { iconTheme: { primary: '#00d4ff', secondary: '#020817' } },
          error: { iconTheme: { primary: '#ff6b8a', secondary: '#020817' } },
        }}
      />
    </>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  )
}

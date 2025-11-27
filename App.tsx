
import React from 'react';
import { HashRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { StoreProvider, useStore } from './context/StoreContext';
import { POS } from './components/POS';
import Dashboard from './components/Dashboard';
import Login from './components/Login';
import AdminDashboard from './components/AdminDashboard';

// Secure Route Wrapper
const ProtectedRoute: React.FC<{ children: React.ReactElement }> = ({ children }) => {
    const { staffSession } = useStore();
    if (!staffSession) {
        return <Navigate to="/login" replace />;
    }
    return children;
};

// Simple wrapper to check ADMIN role specifically
const AdminRoute: React.FC<{ children: React.ReactElement }> = ({ children }) => {
    const { staffSession } = useStore();
    if (!staffSession) return <Navigate to="/login" replace />;
    if (staffSession.role !== 'ADMIN') return <Navigate to="/" replace />;
    return children;
};

const FieldOpsPlaceholder = () => (
     <div className="p-10 text-center">
        <h1 className="text-3xl font-bold mb-4">Field Ops App</h1>
        <p className="text-slate-500">Placeholder for Technician Features</p>
        <a href="#/" className="text-blue-600 hover:underline mt-4 block">Retour au menu</a>
    </div>
);

const AppContent: React.FC = () => {
    const { staffSession } = useStore();
    return (
        <Routes>
          <Route path="/login" element={staffSession ? <Navigate to="/" replace /> : <Login />} />
          <Route path="/" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
          <Route path="/pos" element={<ProtectedRoute><POS /></ProtectedRoute>} />
          <Route path="/admin/dashboard" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
          <Route path="/field-ops-app-v2" element={<ProtectedRoute><FieldOpsPlaceholder /></ProtectedRoute>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
    );
}

const App: React.FC = () => {
  return (
    <StoreProvider>
      <Router>
        <AppContent />
      </Router>
    </StoreProvider>
  );
};

export default App;

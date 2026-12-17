import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function LoadingSpinner({ label = 'Loading RentMate...' }) {
  return (
    <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 py-12">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand-primary border-t-transparent" />
      <p className="text-sm font-medium text-textSecondary">{label}</p>
    </div>
  );
}

export function ProtectedRoute({ children, roles }) {
  const { user, loading, isAuthenticated } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingSpinner label="Verifying your secure session..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (roles && roles.length > 0 && !roles.includes(user.role)) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="rm-card p-8">
          <h2 className="text-xl font-bold text-textPrimary">Access Restricted</h2>
          <p className="mt-2 text-sm text-textSecondary">
            This area requires <strong>{roles.join(' or ')}</strong> permissions. Your current role
            is <strong className="uppercase">{user.role}</strong>.
          </p>
          <a href="/" className="rm-btn-primary mt-5">
            Return to Homepage
          </a>
        </div>
      </div>
    );
  }

  return children;
}

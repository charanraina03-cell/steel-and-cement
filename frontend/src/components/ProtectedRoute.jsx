import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Spinner from './ui/Spinner';

export default function ProtectedRoute({ children, allowedRoles, requiredPermission }) {
  const { user, loading, hasPermission } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Spinner label="Verifying session..." />
      </div>
    );
  }

  if (!user) {
    const isCustomerOnly = allowedRoles && allowedRoles.length === 1 && allowedRoles[0] === 'customer';
    return <Navigate to={isCustomerOnly ? '/portal/login' : '/admin/login'} replace />;
  }

  if (user.role === 'super_admin') {
    return children;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    if (user.role === 'customer') {
      return <Navigate to="/portal" replace />;
    }
    if (user.role === 'delivery') {
      return <Navigate to="/admin/deliveries" replace />;
    }
    return <Navigate to="/admin/dashboard" replace />;
  }

  if (requiredPermission && !hasPermission(requiredPermission)) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  return children;
}

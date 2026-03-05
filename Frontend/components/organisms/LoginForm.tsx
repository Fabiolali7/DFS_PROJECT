import React, { useState } from 'react';
import { Card } from '../atoms/Card';
import { Button } from '../atoms/Button';
import { FormField } from '../molecules/FormField';
import { Loader2, AlertCircle, Clock } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

interface LoginFormProps {
  onLogin: () => void;
}

export const LoginForm: React.FC<LoginFormProps> = ({ onLogin }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isPending, setIsPending] = useState(false);
  const [loading, setLoading] = useState(false);
  const { login: authLogin } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    // Don't submit if already loading
    if (loading) {
      return;
    }
    
    setError('');
    setIsPending(false);
    setLoading(true);

    try {
      await authLogin(username, password);
      // Only call onLogin if login was successful (no error thrown)
      setLoading(false);
      onLogin();
    } catch (err) {
      console.error('Login error:', err);
      const errorMessage = err instanceof Error ? err.message : 'Invalid credentials. Please try again.';
      const isPendingError = errorMessage.toLowerCase().includes('pending') || 
                            errorMessage.toLowerCase().includes('approval') ||
                            errorMessage.toLowerCase().includes('inactive');
      
      setIsPending(isPendingError);
      // For pending/inactive accounts, show a friendly warning message
      if (isPendingError) {
        if (errorMessage.toLowerCase().includes('pending')) {
          setError('Your account is pending approval. Please wait for an administrator to activate your account.');
        } else {
          setError('Your account is pending approval. Please contact an administrator.');
        }
      } else {
        setError(errorMessage);
      }
      setLoading(false);
      // Don't call onLogin() on error - stay on login page
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-bk-light dark:bg-slate-900 p-4">
      <Card className="w-full max-w-md p-8 shadow-xl border-t-4 border-t-bk-blue">
        <div className="flex flex-col items-center mb-8">
          <div className="mb-4 flex items-center justify-center">
            <img src="/bk_logo.png" alt="Bank of Kigali Logo" className="w-8 h-8 object-contain" />
          </div>

          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">SIGN IN</h1>
          <p className="text-slate-500 text-sm mt-1">DFS</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6" noValidate>
          <FormField 
            label="Username" 
            id="username" 
            type="text" 
            placeholder="Enter your username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          <FormField 
            label="Password" 
            id="password" 
            type="password" 
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          {error && (
            <div className={`p-4 rounded-lg text-sm border ${
              isPending 
                ? 'bg-yellow-50 dark:bg-yellow-900/20 text-yellow-800 dark:text-yellow-200 border-yellow-200 dark:border-yellow-800' 
                : 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 border-red-100 dark:border-red-800'
            }`}>
              <div className="flex items-start gap-2">
                {isPending ? (
                  <Clock className="mt-0.5 flex-shrink-0" size={18} />
                ) : (
                  <AlertCircle className="mt-0.5 flex-shrink-0" size={18} />
                )}
                <div className="flex-1">
                  <p className="font-medium mb-1">
                    {isPending ? 'Warning' : 'Authentication Error'}
                  </p>
                  <p className="text-sm">{error}</p>
                </div>
              </div>
            </div>
          )}

          <Button type="submit" fullWidth disabled={loading || !username.trim() || !password.trim()}>
            {loading ? (
              <span className="flex items-center justify-center">
                <Loader2 className="animate-spin mr-2" size={18} /> Signing in...
              </span>
            ) : 'Sign In'}
          </Button>
        </form>
        
        <div className="mt-6 text-center text-xs text-slate-400">
          Protected by DFS Security Protocols
        </div>
      </Card>
    </div>
  );
};
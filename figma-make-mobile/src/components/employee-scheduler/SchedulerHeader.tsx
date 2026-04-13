import type { User } from '@supabase/supabase-js';
import { Calendar } from 'lucide-react';

import { Button } from '../ui/button';

export function SchedulerHeader({
  user,
  onOpenAuth,
  onOpenAccount,
}: {
  user: User | null;
  onOpenAuth: () => void;
  onOpenAccount: () => void;
}) {
  return (
    <header className="relative z-[200] pointer-events-auto bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 px-6 py-3 flex items-center justify-between shadow-lg">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 bg-white/20 backdrop-blur-sm rounded-lg flex items-center justify-center">
          <Calendar className="w-5 h-5 text-white" />
        </div>
        <h1 className="text-xl text-white tracking-tight">Minimal Time-Off</h1>
      </div>
      <div className="flex items-center gap-3">
        {user ? (
          <>
            <span className="max-w-[220px] truncate text-xs text-white/80">
              {user.email ?? user.user_metadata?.full_name ?? 'Signed in'}
            </span>
            <Button
              variant="secondary"
              className="bg-white/20 text-white hover:bg-white/30 shadow-md h-8"
              onClick={onOpenAccount}
            >
              Account
            </Button>
          </>
        ) : (
          <Button
            variant="secondary"
            className="bg-white text-indigo-600 hover:bg-white/90 shadow-md h-8"
            onClick={onOpenAuth}
          >
            Sign in
          </Button>
        )}
      </div>
    </header>
  );
}


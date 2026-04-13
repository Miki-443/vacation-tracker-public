import type { Dispatch, SetStateAction } from 'react';
import type { User } from '@supabase/supabase-js';

import { AccountModal } from '../AccountModal';
import { AuthModal } from '../AuthModal';
import { ManageAccessModal } from '../ManageAccessModal';
import { SchedulerHeader } from './SchedulerHeader';

type SchedulerHeaderModalsProps = {
  user: User | null;
  isAuthOpen: boolean;
  setIsAuthOpen: Dispatch<SetStateAction<boolean>>;
  isAccountOpen: boolean;
  setIsAccountOpen: Dispatch<SetStateAction<boolean>>;
  isManageAccessOpen: boolean;
  setIsManageAccessOpen: Dispatch<SetStateAction<boolean>>;
  companyId: string | null;
  activeCompanyName: string;
};

export function SchedulerHeaderModals({
  user,
  isAuthOpen,
  setIsAuthOpen,
  isAccountOpen,
  setIsAccountOpen,
  isManageAccessOpen,
  setIsManageAccessOpen,
  companyId,
  activeCompanyName,
}: SchedulerHeaderModalsProps) {
  return (
    <>
      <SchedulerHeader
        user={user}
        onOpenAuth={() => setIsAuthOpen(true)}
        onOpenAccount={() => setIsAccountOpen(true)}
      />
      <AuthModal open={isAuthOpen} onOpenChange={setIsAuthOpen} />
      <AccountModal open={isAccountOpen} onOpenChange={setIsAccountOpen} />
      <ManageAccessModal
        open={isManageAccessOpen}
        onOpenChange={setIsManageAccessOpen}
        companyId={companyId}
        companyName={activeCompanyName}
      />
    </>
  );
}

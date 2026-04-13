import { useCallback, useEffect, useState } from 'react';
import type { SetStateAction } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@/types/supabase';

import { getSupabaseClient } from '../lib/supabaseClient';
import { useAuth } from '../contexts/AuthContext';

const DEMO_COMPANY_ID = '55ec6ded-31a6-4369-9a85-cae27a217f36';
const COMPANY_STORAGE_KEY = 'companyId';

const EMPLOYEE_SEED = [
  'John Smith',
  'Sarah Wilson',
  'Mike Jackson',
  'Emma Davis',
  'Alex Brown',
  'Lisa Chen',
  'David Miller',
  'Rachel Green',
  'Tom Wilson',
  'Anna Taylor',
  'Kevin Lee',
  'Sofia Garcia',
  'James White',
  'Maria Lopez',
  'Ryan Clark',
  'Nina Patel',
  'Chris Evans',
  'Maya Singh',
  'Luke Adams',
  'Zoe Parker',
] as const;

const STATUS_SEED = [
  { name: 'vacation', color: '#1E90FF', emoji: '🏖️' },
  { name: 'sick', color: '#EF4444', emoji: '🤧' },
  { name: 'holiday', color: '#22C55E', emoji: '🎊' },
  { name: 'unpaid', color: '#F59E0B', emoji: '💸' },
] as const;

export interface BootstrapCompany {
  id: string;
  name: string;
  created_at: string | null;
}

export interface BootstrapEmployee {
  id: string;
  company_id: string | null;
  name: string;
  birthday: string | null;
  first_day: string | null;
  created_at: string | null;
}

export interface BootstrapStatus {
  id: string;
  company_id: string | null;
  name: string;
  color: string;
  emoji: string | null;
  created_at: string | null;
  deleted_at: string | null;
}

export interface BootstrapDayOff {
  company_id: string;
  employee_id: string;
  date: string;
  status_id: string | null;
}

export interface BootstrapTagType {
  id: string;
  company_id: string | null;
  name: string;
  created_at: string | null;
}

export interface BootstrapTag {
  id: string;
  company_id: string | null;
  tag_type_id: string;
  name: string;
  color: string;
  created_at: string | null;
}

export interface BootstrapEmployeeTag {
  id: string;
  company_id: string | null;
  employee_id: string;
  tag_id: string;
  tag_type_id: string;
  created_at: string | null;
}

interface BootstrapState {
  loading: boolean;
  error: string | null;
  companyId: string | null;
  companies: BootstrapCompany[];
  employees: BootstrapEmployee[];
  statuses: BootstrapStatus[];
  daysOff: BootstrapDayOff[];
  tagTypes: BootstrapTagType[];
  tags: BootstrapTag[];
  employeeTags: BootstrapEmployeeTag[];
}

export interface BootstrapStateWithActions extends BootstrapState {
  setCompanyId: (companyId: string) => void;
  createCompany: (name: string) => Promise<{ error: string | null }>;
  setEmployees: (updater: SetStateAction<BootstrapEmployee[]>) => void;
  setStatuses: (updater: SetStateAction<BootstrapStatus[]>) => void;
  setTagTypes: (updater: SetStateAction<BootstrapTagType[]>) => void;
  setTags: (updater: SetStateAction<BootstrapTag[]>) => void;
  setEmployeeTags: (updater: SetStateAction<BootstrapEmployeeTag[]>) => void;
}

const readStoredCompanyId = () => {
  if (typeof window === 'undefined') {
    return null;
  }

  return window.localStorage.getItem(COMPANY_STORAGE_KEY);
};

const writeStoredCompanyId = (companyId: string) => {
  if (typeof window === 'undefined') {
    return;
  }

  window.localStorage.setItem(COMPANY_STORAGE_KEY, companyId);
};

const sortCompanies = (companies: BootstrapCompany[]) => {
  return [...companies].sort((a, b) => {
    if (a.id === DEMO_COMPANY_ID) {
      return -1;
    }
    if (b.id === DEMO_COMPANY_ID) {
      return 1;
    }
    return a.name.localeCompare(b.name);
  });
};

const fetchAccessibleCompanies = async (
  supabase: SupabaseClient<Database>,
  userId: string | null,
) => {
  const companyIds = new Set<string>([DEMO_COMPANY_ID]);

  if (userId) {
    const { data, error } = await supabase
      .from('company_members')
      .select('company_id')
      .eq('user_id', userId);

    if (error) {
      console.warn('[bootstrap] Unable to load company memberships', error);
    } else {
      data?.forEach(entry => {
        companyIds.add(entry.company_id);
      });
    }
  }

  const ids = Array.from(companyIds);
  const { data, error } = await supabase
    .from('companies')
    .select('id, name, created_at')
    .in('id', ids)
    .order('created_at', { ascending: true });

  if (error) {
    throw error;
  }

  let companies = data ?? [];

  if (!companies.some(company => company.id === DEMO_COMPANY_ID)) {
    companies = [
      ...companies,
      {
        id: DEMO_COMPANY_ID,
        name: 'Demo Workspace',
        created_at: null,
      },
    ];
  }

  return sortCompanies(companies);
};

const syncCompanyMembersForUser = async (
  supabase: SupabaseClient<Database>,
  userId: string,
  email: string,
) => {
  const normalizedEmail = email.trim().toLowerCase();
  const domain = normalizedEmail.split('@')[1]?.toLowerCase() ?? null;

  if (!normalizedEmail || !domain) {
    return;
  }

  let emailRows: Array<{ id: string; company_id: string; user_id: string | null }> = [];

  try {
    const { data, error } = await supabase
      .from('company_members')
      .select('id, company_id, user_id')
      .ilike('email', normalizedEmail);

    if (error) {
      console.warn('[bootstrap] Unable to match email membership rows', error);
    } else {
      emailRows = data ?? [];
    }
  } catch (error) {
    console.warn('[bootstrap] Unable to match email membership rows', error);
  }

  const rowsToUpdate = emailRows.filter(row => row.user_id === null);
  if (rowsToUpdate.length > 0) {
    try {
      const { error } = await supabase
        .from('company_members')
        .update({ user_id: userId, email: normalizedEmail })
        .in(
          'id',
          rowsToUpdate.map(row => row.id),
        );

      if (error) {
        console.warn('[bootstrap] Unable to attach user_id to email rows', error);
      }
    } catch (error) {
      console.warn('[bootstrap] Unable to attach user_id to email rows', error);
    }
  }

  const existingCompanyIds = new Set<string>();

  try {
    const { data, error } = await supabase
      .from('company_members')
      .select('company_id')
      .eq('user_id', userId);

    if (error) {
      console.warn('[bootstrap] Unable to load user memberships', error);
    } else {
      data?.forEach(entry => {
        existingCompanyIds.add(entry.company_id);
      });
    }
  } catch (error) {
    console.warn('[bootstrap] Unable to load user memberships', error);
  }

  emailRows.forEach(entry => {
    existingCompanyIds.add(entry.company_id);
  });

  const domainShareEmail = `*@${domain}`;

  try {
    const { data, error } = await supabase
      .from('company_members')
      .select('company_id, role')
      .is('user_id', null)
      .eq('email', domainShareEmail);

    if (error) {
      console.warn('[bootstrap] Unable to load domain-shared memberships', error);
      return;
    }

    const payload =
      data
        ?.filter(entry => !existingCompanyIds.has(entry.company_id))
        .map(entry => ({
          company_id: entry.company_id,
          user_id: userId,
          email: normalizedEmail,
          role: entry.role ?? 'viewer',
        })) ?? [];

    if (payload.length === 0) {
      return;
    }

    const { error: insertError } = await supabase.from('company_members').insert(payload);
    if (insertError) {
      console.warn('[bootstrap] Unable to attach domain memberships', insertError);
    }
  } catch (error) {
    console.warn('[bootstrap] Unable to attach domain memberships', error);
  }
};

const resolveSelectedCompanyId = (
  companies: BootstrapCompany[],
  storedCompanyId: string | null,
) => {
  const storedCompany = storedCompanyId
    ? companies.find(company => company.id === storedCompanyId) ?? null
    : null;

  if (storedCompany && storedCompany.id !== DEMO_COMPANY_ID) {
    return storedCompany.id;
  }

  const nonDemoCompany = companies.find(company => company.id !== DEMO_COMPANY_ID) ?? null;
  if (nonDemoCompany) {
    return nonDemoCompany.id;
  }

  if (storedCompany) {
    return storedCompany.id;
  }

  const demoCompany = companies.find(company => company.id === DEMO_COMPANY_ID);
  return demoCompany?.id ?? companies[0]?.id ?? null;
};

const seedEmployees = async (supabase: SupabaseClient<Database>, companyId: string) => {
  const { data: existing, error } = await supabase
    .from('employees')
    .select('id')
    .eq('company_id', companyId)
    .is('deleted_at', null)
    .limit(1);

  if (error) {
    throw error;
  }

  if (existing && existing.length > 0) {
    return;
  }

  const now = Date.now();
  const payload = EMPLOYEE_SEED.map((name, index) => ({
    company_id: companyId,
    name,
    birthday: null,
    first_day: null,
    created_at: new Date(now + index).toISOString(),
  }));

  const { error: insertError } = await supabase.from('employees').insert(payload);

  if (insertError) {
    throw insertError;
  }
};

const seedStatuses = async (supabase: SupabaseClient<Database>, companyId: string) => {
  const { data: existing, error } = await supabase
    .from('statuses')
    .select('id')
    .eq('company_id', companyId)
    .limit(1);

  if (error) {
    throw error;
  }

  if (existing && existing.length > 0) {
    return;
  }

  const now = Date.now();
  const payload = STATUS_SEED.map((status, index) => ({
    company_id: companyId,
    name: status.name,
    color: status.color,
    emoji: status.emoji,
    created_at: new Date(now + index).toISOString(),
  }));

  const { error: insertError } = await supabase.from('statuses').insert(payload);

  if (insertError) {
    throw insertError;
  }
};

const fetchInitialData = async (supabase: SupabaseClient<Database>, companyId: string) => {
  const [
    { data: employees, error: employeesError },
    { data: statuses, error: statusesError },
    { data: tagTypes, error: tagTypesError },
    { data: tags, error: tagsError },
    { data: employeeTags, error: employeeTagsError },
  ] = await Promise.all([
    supabase
      .from('employees')
      .select('id, company_id, name, birthday, first_day, created_at')
      .eq('company_id', companyId)
      .is('deleted_at', null)
      .order('created_at', { ascending: true }),
    supabase
      .from('statuses')
      .select('id, company_id, name, color, emoji, created_at, deleted_at')
      .eq('company_id', companyId)
      .order('created_at', { ascending: true }),
    supabase
      .from('tag_types')
      .select('id, company_id, name, created_at')
      .eq('company_id', companyId)
      .order('created_at', { ascending: true }),
    supabase
      .from('tags')
      .select('id, company_id, tag_type_id, name, color, created_at')
      .eq('company_id', companyId)
      .order('created_at', { ascending: true }),
    supabase
      .from('employee_tags')
      .select('id, company_id, employee_id, tag_id, tag_type_id, created_at')
      .eq('company_id', companyId)
      .order('created_at', { ascending: true }),
  ]);

  if (employeesError) {
    throw employeesError;
  }

  if (statusesError) {
    throw statusesError;
  }

  if (tagTypesError) {
    throw tagTypesError;
  }

  if (tagsError) {
    throw tagsError;
  }

  if (employeeTagsError) {
    throw employeeTagsError;
  }

  // Employees and statuses are awaited above before reading days_off so downstream consumers
  // always receive people/status metadata prior to day assignments.
  const { data: daysOff, error: daysOffError } = await supabase
    .from('days_off')
    .select('company_id, employee_id, date, status_id')
    .eq('company_id', companyId)
    .order('date', { ascending: true });

  if (daysOffError) {
    throw daysOffError;
  }

  return {
    employees: employees ?? [],
    statuses: statuses ?? [],
    daysOff:
      daysOff?.map(record => ({
        company_id: record.company_id,
        employee_id: record.employee_id,
        date: record.date,
        status_id: record.status_id ?? null,
      })) ?? [],
    tagTypes: tagTypes ?? [],
    tags: tags ?? [],
    employeeTags: employeeTags ?? [],
  };
};

export const useBootstrapTenant = (): BootstrapStateWithActions => {
  const { user, isReady } = useAuth();
  const [state, setState] = useState<BootstrapState>({
    loading: true,
    error: null,
    companyId: null,
    companies: [],
    employees: [],
    statuses: [],
    daysOff: [],
    tagTypes: [],
    tags: [],
    employeeTags: [],
  });

  useEffect(() => {
    if (!isReady) {
      return;
    }

    let isActive = true;

    const loadCompanies = async () => {
      try {
        const supabase = getSupabaseClient();

        if (user?.id && user.email) {
          await syncCompanyMembersForUser(supabase, user.id, user.email);
        }

        const companies = await fetchAccessibleCompanies(
          supabase,
          user?.id ?? null,
        );
        const storedCompanyId = readStoredCompanyId();
        const resolvedCompanyId = resolveSelectedCompanyId(companies, storedCompanyId);

        if (!isActive) {
          return;
        }

        if (resolvedCompanyId) {
          writeStoredCompanyId(resolvedCompanyId);
        }

        setState(prev => ({
          ...prev,
          companies,
          companyId: resolvedCompanyId,
          error: null,
        }));
      } catch (error) {
        console.error(error);

        if (!isActive) {
          return;
        }

        setState(prev => ({
          ...prev,
          loading: false,
          error: error instanceof Error ? error.message : 'Unable to load companies.',
        }));
      }
    };

    loadCompanies();

    return () => {
      isActive = false;
    };
  }, [isReady, user?.email, user?.id]);

  useEffect(() => {
    if (!isReady) {
      return;
    }

    const companyId = state.companyId;
    if (!companyId) {
      setState(prev => ({
        ...prev,
        loading: false,
        employees: [],
        statuses: [],
        daysOff: [],
        tagTypes: [],
        tags: [],
        employeeTags: [],
      }));
      return;
    }

    let isActive = true;

    const bootstrap = async () => {
      try {
        setState(prev => ({
          ...prev,
          loading: true,
          error: null,
          employees: [],
          statuses: [],
          daysOff: [],
          tagTypes: [],
          tags: [],
          employeeTags: [],
        }));

        const supabase = getSupabaseClient();
        await seedEmployees(supabase, companyId);
        await seedStatuses(supabase, companyId);

        const { employees, statuses, daysOff, tagTypes, tags, employeeTags } =
          await fetchInitialData(supabase, companyId);

        if (!isActive) {
          return;
        }

        setState(prev => ({
          ...prev,
          loading: false,
          error: null,
          employees,
          statuses,
          daysOff,
          tagTypes,
          tags,
          employeeTags,
        }));
      } catch (error) {
        console.error(error);

        if (!isActive) {
          return;
        }

        setState(prev => ({
          ...prev,
          loading: false,
          error: error instanceof Error ? error.message : 'Something went wrong.',
        }));
      }
    };

    bootstrap();

    return () => {
      isActive = false;
    };
  }, [isReady, state.companyId]);

  const setCompanyId = useCallback((companyId: string) => {
    setState(prev => {
      if (prev.companyId === companyId) {
        return prev;
      }

      return {
        ...prev,
        companyId,
      };
    });
    writeStoredCompanyId(companyId);
  }, []);

  const createCompany = useCallback(
    async (name: string) => {
      if (!user) {
        return { error: 'Sign in to create a company.' };
      }

      const userEmail = user.email?.toLowerCase();
      if (!userEmail) {
        return { error: 'Add a verified email before creating a company.' };
      }

      const trimmedName = name.trim();
      if (!trimmedName) {
        return { error: 'Company name is required.' };
      }

      if (typeof crypto === 'undefined' || typeof crypto.randomUUID !== 'function') {
        return { error: 'This browser does not support secure ID generation.' };
      }

      const companyId = crypto.randomUUID();

      try {
        const supabase = getSupabaseClient();
        const { error: companyError } = await supabase
          .from('companies')
          .insert({ id: companyId, name: trimmedName });

        if (companyError) {
          return { error: companyError?.message ?? 'Failed to create company.' };
        }

        const { error: memberError } = await supabase.from('company_members').insert({
          company_id: companyId,
          user_id: user.id,
          email: userEmail,
          role: 'admin',
        });

        if (memberError) {
          return { error: memberError.message };
        }

        const { data: company, error: companySelectError } = await supabase
          .from('companies')
          .select('id, name, created_at')
          .eq('id', companyId)
          .single();

        if (companySelectError || !company) {
          return { error: companySelectError?.message ?? 'Failed to load company.' };
        }

        setState(prev => ({
          ...prev,
          companies: sortCompanies([...prev.companies, company]),
          companyId: company.id,
        }));
        writeStoredCompanyId(company.id);

        return { error: null };
      } catch (error) {
        return { error: error instanceof Error ? error.message : 'Failed to create company.' };
      }
    },
    [user],
  );

  const setEmployees = useCallback((updater: SetStateAction<BootstrapEmployee[]>) => {
    setState(prev => {
      const nextEmployees =
        typeof updater === 'function'
          ? (updater as (prevEmployees: BootstrapEmployee[]) => BootstrapEmployee[])(prev.employees)
          : updater;

      if (nextEmployees === prev.employees) {
        return prev;
      }

      return {
        ...prev,
        employees: nextEmployees,
      };
    });
  }, []);

  const setStatuses = useCallback((updater: SetStateAction<BootstrapStatus[]>) => {
    setState(prev => {
      const nextStatuses =
        typeof updater === 'function'
          ? (updater as (prevStatuses: BootstrapStatus[]) => BootstrapStatus[])(prev.statuses)
          : updater;

      if (nextStatuses === prev.statuses) {
        return prev;
      }

      return {
        ...prev,
        statuses: nextStatuses,
      };
    });
  }, []);

  const setTags = useCallback((updater: SetStateAction<BootstrapTag[]>) => {
    setState(prev => {
      const nextTags =
        typeof updater === 'function'
          ? (updater as (prevTags: BootstrapTag[]) => BootstrapTag[])(prev.tags)
          : updater;

      if (nextTags === prev.tags) {
        return prev;
      }

      return {
        ...prev,
        tags: nextTags,
      };
    });
  }, []);

  const setTagTypes = useCallback((updater: SetStateAction<BootstrapTagType[]>) => {
    setState(prev => {
      const nextTagTypes =
        typeof updater === 'function'
          ? (updater as (prevTagTypes: BootstrapTagType[]) => BootstrapTagType[])(prev.tagTypes)
          : updater;

      if (nextTagTypes === prev.tagTypes) {
        return prev;
      }

      return {
        ...prev,
        tagTypes: nextTagTypes,
      };
    });
  }, []);

  const setEmployeeTags = useCallback((updater: SetStateAction<BootstrapEmployeeTag[]>) => {
    setState(prev => {
      const nextEmployeeTags =
        typeof updater === 'function'
          ? (updater as (prevEmployeeTags: BootstrapEmployeeTag[]) => BootstrapEmployeeTag[])(prev.employeeTags)
          : updater;

      if (nextEmployeeTags === prev.employeeTags) {
        return prev;
      }

      return {
        ...prev,
        employeeTags: nextEmployeeTags,
      };
    });
  }, []);

  return {
    ...state,
    setCompanyId,
    createCompany,
    setEmployees,
    setStatuses,
    setTagTypes,
    setTags,
    setEmployeeTags,
  };
};

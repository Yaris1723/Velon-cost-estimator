import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { hashPassword, isHashed, verifyPassword } from '@/lib/password';

/** First sign-in only: the app makes the admin replace it before anything opens. */
export const STARTER_PASSWORD = 'admin123';
/** Login name of the main admin account. */
export const ADMIN_EMAIL = 'admin@velon';
const OLD_ADMIN_EMAIL = 'admin@velon.com';
export const MIN_PASSWORD_LENGTH = 8;

export interface User {
  name: string;
  email: string;
  role: 'admin' | 'user';
  mustChangePassword?: boolean;
  /** Password is kept in Vercel, the same on every device. */
  managed?: boolean;
}

export interface RegisteredUser {
  name: string;
  email: string;
  password: string;
  role: 'admin' | 'user';
  managed?: boolean;
}

interface AuthStore {
  isAuthenticated: boolean;
  user: User | null;
  registeredUsers: RegisteredUser[];
  
  // Actions
  login: (email: string, password: string) => Promise<{ success: boolean; message: string }>;
  logout: () => void;
  updateProfile: (email: string, name: string) => { success: boolean; message: string };
  createUserAccount: (user: Omit<RegisteredUser, 'role'>) => Promise<{ success: boolean; message: string }>;
  changePassword: (current: string, next: string) => Promise<{ success: boolean; message: string }>;
  verifyAdminPassword: (password: string) => Promise<boolean>;
  deleteUserAccount: (email: string) => void;
}

const INITIAL_USERS: RegisteredUser[] = [
  {
    name: "Admin Velon",
    email: ADMIN_EMAIL,
    password: STARTER_PASSWORD,
    role: "admin"
  }
];

async function checkAdminPassword(password: string): Promise<'ok' | 'wrong' | 'not-configured' | 'error'> {
  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    if (!response.ok) return 'error';
    const { configured, ok } = await response.json();
    return !configured ? 'not-configured' : ok ? 'ok' : 'wrong';
  } catch {
    return 'error';
  }
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set, get) => ({
      isAuthenticated: false,
      user: null,
      registeredUsers: INITIAL_USERS,

      login: async (email, password) => {
        const name = email.trim().toLowerCase();
        const wrong = { success: false, message: "Invalid email or password" };

        if (name === ADMIN_EMAIL) {
          const check = await checkAdminPassword(password);
          if (check === 'error') return { success: false, message: "Could not reach the server. Please try again." };
          if (check === 'wrong') return wrong;
          if (check === 'ok') {
            set((state) => {
              const existing = state.registeredUsers.find((u) => u.email.toLowerCase() === ADMIN_EMAIL);
              const admin: RegisteredUser = {
                name: existing?.name ?? INITIAL_USERS[0].name,
                email: ADMIN_EMAIL,
                password: '',
                role: 'admin',
                managed: true,
              };
              return {
                isAuthenticated: true,
                user: { name: admin.name, email: admin.email, role: admin.role, managed: true },
                registeredUsers: [admin, ...state.registeredUsers.filter((u) => u !== existing)],
              };
            });
            return { success: true, message: "" };
          }
        }

        const found = get().registeredUsers.find((u) => u.email.toLowerCase() === name);
        if (!found || found.managed || !(await verifyPassword(password, found.password))) return wrong;

        const stored = isHashed(found.password) ? found.password : await hashPassword(password);
        set((state) => ({
          isAuthenticated: true,
          user: {
            name: found.name,
            email: found.email,
            role: found.role,
            mustChangePassword: password === STARTER_PASSWORD,
          },
          registeredUsers: state.registeredUsers.map((u) =>
            u.email === found.email ? { ...u, password: stored } : u
          ),
        }));
        return { success: true, message: "" };
      },

      changePassword: async (current, next) => {
        const { user, registeredUsers } = get();
        const account = registeredUsers.find((u) => u.email === user?.email);
        if (!user || !account) return { success: false, message: "Please sign in again." };
        if (account.managed) return { success: false, message: "Change this password in Vercel." };
        if (!(await verifyPassword(current, account.password))) {
          return { success: false, message: "The current password is wrong." };
        }
        if (next.length < MIN_PASSWORD_LENGTH || next === STARTER_PASSWORD) {
          return { success: false, message: `Use a new password with at least ${MIN_PASSWORD_LENGTH} characters.` };
        }
        const password = await hashPassword(next);
        set((state) => ({
          user: { ...user, mustChangePassword: false },
          registeredUsers: state.registeredUsers.map((u) => (u.email === account.email ? { ...u, password } : u)),
        }));
        return { success: true, message: "Password changed." };
      },

      verifyAdminPassword: async (password) => {
        for (const u of get().registeredUsers) {
          if (u.role !== 'admin') continue;
          if (u.managed ? (await checkAdminPassword(password)) === 'ok' : await verifyPassword(password, u.password)) return true;
        }
        return false;
      },

      logout: () => set({
        isAuthenticated: false,
        user: null,
      }),

      updateProfile: (email, name) => {
        const { user, registeredUsers } = get();
        if (!user) return { success: false, message: "Please sign in again." };
        const oldEmail = user.email.toLowerCase();
        const newEmail = user.managed ? ADMIN_EMAIL : email.trim();
        const taken =
          newEmail.toLowerCase() !== oldEmail &&
          (newEmail.toLowerCase() === ADMIN_EMAIL ||
            registeredUsers.some((u) => u.email.toLowerCase() === newEmail.toLowerCase()));
        if (taken) return { success: false, message: "Another account already uses this email." };
        set({
          user: { ...user, email: newEmail, name: name.trim() },
          registeredUsers: registeredUsers.map((u) =>
            u.email.toLowerCase() === oldEmail ? { ...u, email: newEmail, name: name.trim() } : u
          ),
        });
        return { success: true, message: "Profile updated successfully!" };
      },

      createUserAccount: async (newUser) => {
        const email = newUser.email.trim().toLowerCase();
        const exists = email === ADMIN_EMAIL || get().registeredUsers.some((u) => u.email.toLowerCase() === email);
        if (exists) {
          return { success: false, message: "User with this email already exists." };
        }
        if (newUser.password.length < MIN_PASSWORD_LENGTH) {
          return { success: false, message: `Password needs at least ${MIN_PASSWORD_LENGTH} characters.` };
        }
        const userWithRole: RegisteredUser = {
          ...newUser,
          password: await hashPassword(newUser.password),
          role: 'user'
        };
        set((state) => ({
          registeredUsers: [...state.registeredUsers, userWithRole]
        }));
        return { success: true, message: "User account created successfully!" };
      },

      deleteUserAccount: (email) => set((state) => ({
        registeredUsers: state.registeredUsers.filter(
          (u) => u.email.toLowerCase() !== email.toLowerCase()
        )
      }))
    }),
    {
      name: 'velon-auth-storage',
      version: 2,
      // Browsers used before the login name changed: rename the account, keep its password.
      migrate: (persisted) => {
        // Sign in once more, so the shared admin password is checked.
        const state = {
          ...(persisted as Pick<AuthStore, 'registeredUsers'>),
          isAuthenticated: false,
          user: null,
        };
        if (state.registeredUsers.some((u) => u.email.toLowerCase() === ADMIN_EMAIL)) return state as AuthStore;
        const rename = <T extends { email: string }>(u: T): T =>
          u.email.toLowerCase() === OLD_ADMIN_EMAIL ? { ...u, email: ADMIN_EMAIL } : u;
        return {
          ...state,
          registeredUsers: state.registeredUsers.map(rename),
        } as AuthStore;
      },
    }
  )
);

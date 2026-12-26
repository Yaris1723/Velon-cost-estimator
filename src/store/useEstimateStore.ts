import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { INITIAL_RATES } from '@/lib/constants';
import { LIBRARY_MATERIALS } from '@/lib/estimate';
import type { LiveRates } from '@/lib/live-rates';

export type RateMode = 'auto' | 'manual';

export interface ProjectDetails {
  projectName: string;
  clientName: string;
  location: string;
  date: string;
  projectType: 'residential' | 'villa' | 'commercial' | 'warehouse' | 'interior';
  builtUpArea: number;
  floors: number;
  foundationType: string;
  wallThickness: string;
  slabThickness: string;
  rooms: number;
  bathrooms: number;
  staircase: boolean;
  parking: boolean;
  sqFtRate?: number;
  packageType?: string;
  /** 'extension' = new floors on top of a building that already exists. */
  projectScope?: 'new' | 'extension';
  /** Storeys already standing (extension only); `floors` is then the storeys to add. */
  existingFloors?: number;
  rateMode?: RateMode;
  /** When live prices were last put into this estimate. */
  ratesAppliedAt?: string;
  /** Area those live prices were for. */
  ratesRegion?: string;
  /** Printed on the client PDF. */
  notes?: string;
  /** The client is told that labour, transport and lifting come later. */
  labourLater?: boolean;
}

export interface MaterialItem {
  id: string;
  name: string;
  /** Brands or size promised to the client, printed on the client PDF. */
  brand?: string;
  category: string;
  unit: string;
  quantity: number;
  rate: number;
  total: number;
}

export interface EstimateSummary {
  materialTotal: number;
  labourCost: number;
  contractorMargin: number;
  wastage: number;
  transportation: number;
  miscellaneous: number;
  grandTotal: number;
  labourRate?: number;
  existingWork?: number;
}

export interface RateChange {
  id: string;
  at: string;
  name: string;
  from: number;
  to: number;
  source: 'Live' | 'Manual';
}

export interface BackupData {
  estimates: Estimate[];
  customMaterials: CustomMaterial[];
  rateLibrary: Record<string, number>;
}

export interface Estimate {
  id: string;
  details: ProjectDetails;
  materials: MaterialItem[];
  summary: EstimateSummary;
  version: number;
  status?: 'approved' | 'declined' | 'on_hold' | 'pending';
  createdAt: string;
  updatedAt: string;
}

export interface CustomMaterial {
  id: string;
  key: string;
  name: string;
  category: string;
  unit: string;
}

interface EstimateStore {
  estimates: Estimate[];
  currentEstimate: Estimate | null;
  rateLibrary: Record<string, number>;
  customMaterials: CustomMaterial[];
  rateMode: RateMode;
  rateCity: string;
  live: LiveRates | null;
  liveStatus: 'idle' | 'loading' | 'error';
  rateHistory: RateChange[];
  
  // Actions
  addEstimate: (estimate: Estimate) => void;
  updateEstimate: (id: string, estimate: Partial<Estimate>) => void;
  deleteEstimate: (id: string) => void;
  setCurrentEstimate: (estimate: Estimate | null) => void;
  duplicateEstimate: (id: string) => void;
  updateRateLibrary: (key: string, rate: number) => void;
  updateEstimateStatus: (id: string, status: 'approved' | 'declined' | 'on_hold' | 'pending') => void;
  
  // Custom materials
  addCustomMaterialRate: (material: Omit<CustomMaterial, 'id' | 'key'>, rate: number) => void;
  deleteCustomMaterialRate: (id: string) => void;
  clearAllData: () => void;
  
  // Live rates
  setRateMode: (mode: RateMode) => void;
  setRateCity: (city: string) => void;
  fetchLiveRates: () => Promise<boolean>;
  /** Rate for a material in the given mode; falls back to the manual rate. */
  getRate: (key: string, mode?: RateMode) => number;

  restoreBackup: (data: BackupData) => number;
}

const materialName = (state: EstimateStore, key: string) =>
  key === 'labour'
    ? 'Labour'
    : LIBRARY_MATERIALS.find((m) => m.key === key)?.name ??
      state.customMaterials.find((m) => m.key === key)?.name ??
      key;

const HISTORY_LIMIT = 30;

export const useEstimateStore = create<EstimateStore>()(
  persist(
    (set, get) => ({
      estimates: [],
      currentEstimate: null,
      rateLibrary: INITIAL_RATES,
      customMaterials: [],
      rateMode: 'manual',
      rateCity: 'Salem',
      live: null,
      liveStatus: 'idle',
      rateHistory: [],

      addEstimate: (estimate) => set((state) => ({ 
        estimates: [estimate, ...state.estimates] 
      })),

      updateEstimate: (id, updatedFields) => set((state) => ({
        estimates: state.estimates.map((e) => 
          e.id === id ? { ...e, ...updatedFields, updatedAt: new Date().toISOString() } : e
        ),
        currentEstimate: state.currentEstimate?.id === id 
          ? { ...state.currentEstimate, ...updatedFields, updatedAt: new Date().toISOString() } 
          : state.currentEstimate
      })),

      deleteEstimate: (id) => set((state) => ({
        estimates: state.estimates.filter((e) => e.id !== id),
        currentEstimate: state.currentEstimate?.id === id ? null : state.currentEstimate
      })),

      setCurrentEstimate: (estimate) => set({ currentEstimate: estimate }),

      updateRateLibrary: (key, rate) => set((state) => {
        const from = state.rateLibrary[key] ?? INITIAL_RATES[key] ?? 0;
        if (from === rate) return {};
        const change: RateChange = {
          id: crypto.randomUUID(), at: new Date().toISOString(),
          name: materialName(state, key), from, to: rate, source: 'Manual',
        };
        return {
          rateLibrary: { ...state.rateLibrary, [key]: rate },
          rateHistory: [change, ...state.rateHistory].slice(0, HISTORY_LIMIT),
        };
      }),

      setRateMode: (rateMode) => set({ rateMode }),

      setRateCity: (rateCity) => set({ rateCity, liveStatus: 'idle' }),

      fetchLiveRates: async () => {
        const city = get().rateCity;
        set({ liveStatus: 'loading' });
        try {
          const response = await fetch(`/api/rates?city=${encodeURIComponent(city)}`);
          if (!response.ok) throw new Error('Live rates unavailable');
          const live: LiveRates = await response.json();
          // The user picked another city while this was loading.
          if (get().rateCity !== city) return false;
          set((state) => {
            const previous = state.live?.city === city ? state.live.rates : {};
            const changes: RateChange[] = Object.entries(live.rates)
              .filter(([key, r]) => previous[key] && previous[key].rate !== r.rate)
              .map(([key, r]) => ({
                id: crypto.randomUUID(), at: live.fetchedAt,
                name: materialName(state, key), from: previous[key].rate, to: r.rate, source: 'Live' as const,
              }));
            return {
              live,
              liveStatus: 'idle' as const,
              rateHistory: [...changes, ...state.rateHistory].slice(0, HISTORY_LIMIT),
            };
          });
          return true;
        } catch {
          if (get().rateCity === city) set({ liveStatus: 'error' });
          return false;
        }
      },

      getRate: (key, mode) => {
        const { rateMode, rateCity, live, rateLibrary } = get();
        const liveRate = live?.city === rateCity ? live.rates[key]?.rate : undefined;
        if ((mode ?? rateMode) === 'auto' && liveRate !== undefined) return liveRate;
        return rateLibrary[key] ?? INITIAL_RATES[key] ?? 0;
      },

      restoreBackup: (data) => {
        const current = new Map(get().estimates.map((e) => [e.id, e]));
        let restored = 0;
        for (const e of data.estimates) {
          const existing = current.get(e.id);
          if (!existing || existing.updatedAt < e.updatedAt) {
            current.set(e.id, e);
            restored++;
          }
        }
        set((state) => ({
          estimates: [...current.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
          customMaterials: [
            ...state.customMaterials,
            ...data.customMaterials.filter((m) => !state.customMaterials.some((c) => c.id === m.id)),
          ],
          rateLibrary: { ...state.rateLibrary, ...data.rateLibrary },
        }));
        return restored;
      },

      updateEstimateStatus: (id, status) => set((state) => ({
        estimates: state.estimates.map((e) => 
          e.id === id ? { ...e, status, updatedAt: new Date().toISOString() } : e
        ),
        currentEstimate: state.currentEstimate?.id === id 
          ? { ...state.currentEstimate, status, updatedAt: new Date().toISOString() } 
          : state.currentEstimate
      })),

      duplicateEstimate: (id) => {
        const estimate = get().estimates.find((e) => e.id === id);
        if (estimate) {
          const newId = crypto.randomUUID();
          const newEstimate = {
            ...estimate,
            id: newId,
            version: estimate.version + 1,
            status: 'pending' as const,
            details: { ...estimate.details, projectName: `${estimate.details.projectName} (Copy)` },
            materials: estimate.materials.map(m => ({ ...m })),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          set((state) => ({ estimates: [newEstimate, ...state.estimates] }));
        }
      },

      addCustomMaterialRate: (material, rate) => set((state) => {
        const id = crypto.randomUUID();
        const key = `custom_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        const newMaterial = { ...material, id, key };
        return {
          customMaterials: [...state.customMaterials, newMaterial],
          rateLibrary: { ...state.rateLibrary, [key]: rate }
        };
      }),

      deleteCustomMaterialRate: (id) => set((state) => {
        const material = state.customMaterials.find(m => m.id === id);
        if (!material) return {};
        const newRateLibrary = { ...state.rateLibrary };
        delete newRateLibrary[material.key];
        return {
          customMaterials: state.customMaterials.filter(m => m.id !== id),
          rateLibrary: newRateLibrary
        };
      }),

      clearAllData: () => set({
        estimates: [],
        currentEstimate: null,
        customMaterials: [],
        rateLibrary: INITIAL_RATES,
        rateHistory: []
      }),
    }),
    {
      name: 'velon-estimates-storage',
      partialize: (state) => ({
        estimates: state.estimates,
        currentEstimate: state.currentEstimate,
        rateLibrary: state.rateLibrary,
        customMaterials: state.customMaterials,
        rateMode: state.rateMode,
        rateCity: state.rateCity,
        live: state.live,
        rateHistory: state.rateHistory,
      }),
    }
  )
);


import { create } from 'zustand';

const GAS_WEBHOOK_URL = "あなたのGAS_URL";

type Record = {
  id: string;
  name: string;
  date: string;
  status: '欠席' | '10時参加';
  timestamp: string;
};

type Member = {
  id: string;
  name: string;
  status: '欠席' | '10時参加' | null;
};

type Store = {
  userId: string;
  records: Record[];
  members: Member[];
  selectedDate: Date;

  setUserId: (id: string) => void;
  setMembers: (members: Member[]) => void;
  setSelectedDate: (date: Date) => void;

  fetchRecords: () => Promise<void>;
  createRecord: () => Promise<void>;
  deleteRecord: (id: string) => Promise<void>;
};

const generateId = () => Math.random().toString(36).substring(2);

const formatDate = (date: Date) =>
  `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;

export const useAttendanceStore = create<Store>((set, get) => ({
  userId: '',
  records: [],
  members: [{ id: generateId(), name: '', status: null }],
  selectedDate: new Date(),

  setUserId: (id) => set({ userId: id }),
  setMembers: (members) => set({ members }),
  setSelectedDate: (date) => set({ selectedDate: date }),

  // 🔥 GET
  fetchRecords: async () => {
    const { userId } = get();

    const res = await fetch(`${GAS_WEBHOOK_URL}?userId=${userId}`);
    const data = await res.json();

    set({ records: data });
  },

  // 🔥 CREATE
  createRecord: async () => {
    const { userId, selectedDate, members } = get();

    const payload = {
      type: "create",
      userId,
      date: formatDate(selectedDate),
      members: members.map(m => ({
        name: m.name,
        status: m.status
      }))
    };

    await fetch(GAS_WEBHOOK_URL, {
      method: "POST",
      body: JSON.stringify(payload)
    });

    set({ members: [{ id: generateId(), name: '', status: null }] });

    await get().fetchRecords();
  },

  // 🔥 DELETE
  deleteRecord: async (id) => {
    await fetch(GAS_WEBHOOK_URL, {
      method: "POST",
      body: JSON.stringify({
        type: "delete",
        id
      })
    });

    await get().fetchRecords();
  },
}));
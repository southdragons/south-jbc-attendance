import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  TextInput,
  Alert,
} from 'react-native';
import { GAS_WEBHOOK_URL } from '@/constants/api';

type Member = {
  id: string;
  name: string;
  status: '欠席' | '10時参加' | null;
};

type RecordItem = {
  id: string;
  userId: string;
  timestamp: string;
  name: string;
  date: string;
  status: '欠席' | '10時参加';
};

function generateId() {
  return Math.random().toString(36).substring(2);
}

function getUserId() {
  if (typeof window === 'undefined') return 'server';
  let id = window.localStorage.getItem('userId');
  if (!id) {
    id = Math.random().toString(36).substring(2) + Date.now().toString(36);
    window.localStorage.setItem('userId', id);
  }
  return id;
}

function formatDate(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDisplay(date: Date) {
  return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`;
}

function sameDay(a: Date, b: Date) {
  return formatDate(a) === formatDate(b);
}

function formatDateTimeJP(dateStr?: string) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export default function Screen() {
  const [userId, setUserId] = useState('');
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(new Date());

  const [members, setMembers] = useState<Member[]>([
    { id: generateId(), name: '', status: null },
  ]);

  const [records, setRecords] = useState<RecordItem[]>([]);
  const [toast, setToast] = useState('');

  const today = new Date();

  useEffect(() => {
    const id = getUserId();
    setUserId(id);
  }, []);

  useEffect(() => {
    if (userId) {
      fetchRecords(userId);
      loadSavedNames();
    }
  }, [userId]);

  const days = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();

    const firstDay = new Date(year, month, 1).getDay();
    const lastDate = new Date(year, month + 1, 0).getDate();

    const rows: (Date | null)[][] = [];
    let week: (Date | null)[] = Array(firstDay).fill(null);

    for (let d = 1; d <= lastDate; d++) {
      week.push(new Date(year, month, d));
      if (week.length === 7) {
        rows.push(week);
        week = [];
      }
    }

    if (week.length > 0) {
      while (week.length < 7) week.push(null);
      rows.push(week);
    }

    return rows;
  }, [calendarMonth]);

  async function fetchRecords(uid: string) {
    try {
      const res = await fetch(`${GAS_WEBHOOK_URL}?userId=${encodeURIComponent(uid)}`);
      const text = await res.text();

      let data: RecordItem[];
      try {
        data = JSON.parse(text);
      } catch {
        console.log('GET response:', text);
        throw new Error('GETレスポンスがJSONではありません');
      }

      if (Array.isArray(data)) {
        setRecords(data);
      } else {
        console.log('GET data:', data);
        setRecords([]);
      }
    } catch (e) {
      console.error(e);
      showToast('履歴取得失敗');
    }
  }

  function showToast(message: string) {
    setToast(message);
    setTimeout(() => setToast(''), 2000);
  }

  async function loadSavedNames() {
    if (typeof window === 'undefined') return;
    const raw = window.localStorage.getItem(`names:${userId}`);
    if (!raw) return;

    try {
      const names: string[] = JSON.parse(raw);
      if (names.length > 0) {
        setMembers(
          names.map((name) => ({
            id: generateId(),
            name,
            status: null,
          }))
        );
      }
    } catch (e) {
      console.error(e);
    }
  }

  async function saveNames(validMembers: Member[]) {
    if (typeof window === 'undefined') return;
    const names = validMembers.map((m) => m.name.trim()).filter(Boolean);
    window.localStorage.setItem(`names:${userId}`, JSON.stringify(names));
  }

  const addMember = () => {
    setMembers((prev) => [...prev, { id: generateId(), name: '', status: null }]);
  };

  const removeMember = (id: string) => {
    setMembers((prev) => {
      if (prev.length === 1) return prev;
      return prev.filter((m) => m.id !== id);
    });
  };

  const updateMember = (id: string, key: keyof Member, value: string | null) => {
    setMembers((prev) =>
      prev.map((m) => (m.id === id ? { ...m, [key]: value } : m))
    );
  };

  const prevMonth = () => {
    setCalendarMonth(
      (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
    );
  };

  const nextMonth = () => {
    setCalendarMonth(
      (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
    );
  };

  const handleSubmit = async () => {
    const validMembers = members.filter(
      (m) => m.name.trim() !== '' && m.status !== null
    );

    if (validMembers.length === 0) {
      Alert.alert('確認', '名前とステータスを入力してください。');
      return;
    }

    const payload = {
      type: 'create',
      userId,
      date: formatDate(selectedDate),
      members: validMembers.map((m) => ({
        name: m.name.trim(),
        status: m.status,
      })),
    };

    try {
      const res = await fetch(GAS_WEBHOOK_URL, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      const text = await res.text();
      console.log('POST response:', text);

      await saveNames(validMembers);
      showToast('送信完了');

      setMembers([{ id: generateId(), name: '', status: null }]);
      await fetchRecords(userId);
    } catch (e) {
      console.error(e);
      showToast('送信失敗');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(GAS_WEBHOOK_URL, {
        method: 'POST',
        body: JSON.stringify({
          type: 'delete',
          id,
        }),
      });

      const text = await res.text();
      console.log('DELETE response:', text);

      showToast('削除完了');
      await fetchRecords(userId);
    } catch (e) {
      console.error(e);
      showToast('削除失敗');
    }
  };

  const handleEdit = (r: RecordItem) => {
    setSelectedDate(new Date(r.date));
    setMembers([
      {
        id: generateId(),
        name: r.name,
        status: r.status,
      },
    ]);
    showToast('履歴を読み込みました');
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>⚾ 出欠連絡</Text>

      {toast !== '' && (
        <View style={styles.toastBox}>
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      )}

      <TouchableOpacity
        style={styles.date}
        onPress={() => setCalendarOpen((prev) => !prev)}
      >
        <Text style={styles.dateText}>📅 {formatDisplay(selectedDate)}</Text>
      </TouchableOpacity>

      {calendarOpen && (
        <View style={styles.calendar}>
          <View style={styles.calHeader}>
            <TouchableOpacity onPress={prevMonth} style={styles.monthButton}>
              <Text style={styles.monthButtonText}>◀</Text>
            </TouchableOpacity>

            <Text style={styles.monthTitle}>
              {calendarMonth.getFullYear()}年 {calendarMonth.getMonth() + 1}月
            </Text>

            <TouchableOpacity onPress={nextMonth} style={styles.monthButton}>
              <Text style={styles.monthButtonText}>▶</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.week}>
            {['日', '月', '火', '水', '木', '金', '土'].map((w) => (
              <View key={w} style={styles.day}>
                <Text style={styles.weekLabel}>{w}</Text>
              </View>
            ))}
          </View>

          {days.map((week, i) => (
            <View key={i} style={styles.week}>
              {week.map((d, j) => {
                const isToday = d ? sameDay(d, today) : false;
                const isSelected = d ? sameDay(d, selectedDate) : false;

                return (
                  <TouchableOpacity
                    key={j}
                    style={[
                      styles.day,
                      isToday && styles.today,
                      isSelected && styles.selectedDay,
                    ]}
                    onPress={() => {
                      if (d) {
                        setSelectedDate(d);
                        setCalendarOpen(false);
                      }
                    }}
                    disabled={!d}
                  >
                    <Text
                      style={[
                        styles.dayText,
                        isToday && styles.todayText,
                        isSelected && styles.selectedDayText,
                      ]}
                    >
                      {d ? d.getDate() : ''}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}
        </View>
      )}

      {members.map((m, i) => (
        <View key={m.id} style={styles.card}>
          <Text style={styles.memberTitle}>{i + 1}人目</Text>

          <TextInput
            value={m.name}
            onChangeText={(t) => updateMember(m.id, 'name', t)}
            style={styles.input}
            placeholder="名前"
          />

          <View style={styles.row}>
            <TouchableOpacity
              style={[styles.btn, m.status === '欠席' && styles.red]}
              onPress={() => updateMember(m.id, 'status', '欠席')}
            >
              <Text style={styles.btnText}>❌ 欠席</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.btn, m.status === '10時参加' && styles.orange]}
              onPress={() => updateMember(m.id, 'status', '10時参加')}
            >
              <Text style={styles.btnText}>🕙 10時</Text>
            </TouchableOpacity>
          </View>

          {members.length > 1 && (
            <TouchableOpacity onPress={() => removeMember(m.id)} style={styles.deleteBtn}>
              <Text style={styles.deleteText}>🗑 削除</Text>
            </TouchableOpacity>
          )}
        </View>
      ))}

      <TouchableOpacity style={styles.add} onPress={addMember}>
        <Text style={styles.addText}>➕ 兄弟追加</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.submit} onPress={handleSubmit}>
        <Text style={styles.submitText}>📤 送信</Text>
      </TouchableOpacity>

      <Text style={styles.historyTitle}>履歴（自分のみ）</Text>

      {records.map((r) => (
        <View key={r.id} style={styles.historyCard}>
          <Text style={styles.historyDate}>{formatDateTimeJP(r.timestamp)}</Text>
          <Text style={styles.historyText}>{r.name} - {r.status}</Text>

          <View style={styles.row}>
            <TouchableOpacity onPress={() => handleEdit(r)}>
              <Text style={styles.actionText}>編集</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={() => handleDelete(r.id)}>
              <Text style={styles.actionText}>削除</Text>
            </TouchableOpacity>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f3f4f6' },
  content: { padding: 16, paddingBottom: 40 },

  title: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 16,
  },

  toastBox: {
    backgroundColor: '#2563eb',
    padding: 10,
    borderRadius: 10,
    marginBottom: 10,
  },
  toastText: {
    color: '#fff',
    textAlign: 'center',
    fontWeight: 'bold',
  },

  date: {
    backgroundColor: '#fff',
    padding: 14,
    borderRadius: 12,
    marginBottom: 12,
  },
  dateText: {
    fontSize: 18,
  },

  calendar: {
    backgroundColor: '#fff',
    padding: 12,
    borderRadius: 12,
    marginBottom: 12,
  },

  calHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  monthButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  monthButtonText: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  monthTitle: {
    fontSize: 20,
    fontWeight: 'bold',
  },

  week: {
    flexDirection: 'row',
  },
  weekLabel: {
    fontWeight: 'bold',
    color: '#6b7280',
  },

  day: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    minHeight: 40,
  },
  dayText: {
    fontSize: 16,
    color: '#111827',
  },

  today: {
    backgroundColor: '#bfdbfe',
  },
  todayText: {
    color: '#1d4ed8',
    fontWeight: 'bold',
  },

  selectedDay: {
    backgroundColor: '#2563eb',
  },
  selectedDayText: {
    color: '#fff',
    fontWeight: 'bold',
  },

  card: {
    backgroundColor: '#fff',
    padding: 14,
    borderRadius: 12,
    marginBottom: 12,
  },
  memberTitle: {
    fontSize: 16,
    marginBottom: 8,
  },

  input: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    padding: 12,
    marginVertical: 8,
    borderRadius: 10,
    backgroundColor: '#fff',
  },

  row: {
    flexDirection: 'row',
    gap: 10,
  },

  btn: {
    flex: 1,
    padding: 14,
    backgroundColor: '#e5e7eb',
    borderRadius: 10,
    alignItems: 'center',
  },
  btnText: {
    fontSize: 18,
  },

  red: {
    backgroundColor: '#fecaca',
  },
  orange: {
    backgroundColor: '#fde68a',
  },

  deleteBtn: {
    marginTop: 10,
    alignSelf: 'flex-start',
  },
  deleteText: {
    color: '#374151',
    fontSize: 16,
  },

  add: {
    padding: 16,
    alignItems: 'center',
  },
  addText: {
    fontSize: 18,
    fontWeight: 'bold',
  },

  submit: {
    backgroundColor: '#2563eb',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  submitText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },

  historyTitle: {
    marginTop: 20,
    fontSize: 18,
    fontWeight: 'bold',
  },
  historyCard: {
    backgroundColor: '#fff',
    padding: 12,
    borderRadius: 12,
    marginTop: 8,
  },
  historyDate: {
    color: '#6b7280',
    marginBottom: 4,
  },
  historyText: {
    fontSize: 16,
    marginBottom: 8,
  },
  actionText: {
    color: '#2563eb',
    fontWeight: 'bold',
  },
});
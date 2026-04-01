import React, { useState, useEffect } from 'react';
import { 
  onAuthStateChanged, 
  User as FirebaseUser 
} from 'firebase/auth';
import { 
  doc, 
  getDoc, 
  setDoc, 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  serverTimestamp,
  orderBy,
  getDocs,
  writeBatch,
  getDocFromServer
} from 'firebase/firestore';
import { 
  Plus, 
  LogOut, 
  User as UserIcon, 
  CreditCard, 
  Calendar, 
  CheckCircle2, 
  Circle, 
  ChevronRight,
  ArrowLeft,
  IndianRupee,
  TrendingDown,
  Users
} from 'lucide-react';
import { format } from 'date-fns';
import { auth, db, signInWithGoogle, logout } from './firebase';
import { cn } from './lib/utils';

// --- Types ---
type UserRole = 'lender' | 'borrower';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string;
    email?: string | null;
    emailVerified?: boolean;
    isAnonymous?: boolean;
    tenantId?: string | null;
    providerInfo?: any[];
  }
}

interface UserProfile {
  uid: string;
  email: string;
  role: UserRole;
  displayName: string;
}

interface Loan {
  id: string;
  lenderId: string;
  lenderEmail: string;
  borrowerEmail: string;
  borrowerName: string;
  amount: number;
  dailyAmount: number;
  remainingAmount: number;
  createdAt: any;
  status: 'active' | 'completed';
}

interface Payment {
  day: number;
  isPaid: boolean;
  paidAt?: any;
  amount?: number;
  isManual?: boolean;
}

// --- Error Handling ---
function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// --- Components ---

const AuthScreen = () => (
  <div className="min-h-screen flex items-center justify-center bg-[#f5f5f0] p-4">
    <div className="max-w-md w-full bg-white rounded-[32px] p-8 shadow-sm border border-black/5 text-center">
      <div className="w-16 h-16 bg-[#5A5A40] rounded-full flex items-center justify-center mx-auto mb-6">
        <IndianRupee className="text-white w-8 h-8" />
      </div>
      <h1 className="text-3xl font-serif mb-2">100-Day Finance</h1>
      <p className="text-[#5A5A40]/60 mb-8 italic">Simple daily loan tracking for everyone.</p>
      <button 
        onClick={signInWithGoogle}
        className="w-full bg-[#5A5A40] text-white rounded-full py-4 px-6 font-medium flex items-center justify-center gap-3 hover:bg-[#4A4A30] transition-colors"
      >
        <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" className="w-5 h-5 bg-white rounded-full p-0.5" alt="Google" />
        Continue with Google
      </button>
    </div>
  </div>
);

const RoleSelection = ({ onSelect }: { onSelect: (role: UserRole) => void }) => (
  <div className="min-h-screen flex items-center justify-center bg-[#f5f5f0] p-4">
    <div className="max-w-md w-full bg-white rounded-[32px] p-8 shadow-sm border border-black/5">
      <h2 className="text-2xl font-serif mb-6 text-center">Choose Your Role</h2>
      <div className="grid gap-4">
        <button 
          onClick={() => onSelect('lender')}
          className="p-6 rounded-2xl border-2 border-black/5 hover:border-[#5A5A40] hover:bg-[#5A5A40]/5 transition-all text-left group"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="font-semibold text-lg">I am a Lender</span>
            <Users className="text-[#5A5A40] group-hover:scale-110 transition-transform" />
          </div>
          <p className="text-sm text-black/60">I want to manage loans and track borrower payments.</p>
        </button>
        <button 
          onClick={() => onSelect('borrower')}
          className="p-6 rounded-2xl border-2 border-black/5 hover:border-[#5A5A40] hover:bg-[#5A5A40]/5 transition-all text-left group"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="font-semibold text-lg">I am a Borrower</span>
            <CreditCard className="text-[#5A5A40] group-hover:scale-110 transition-transform" />
          </div>
          <p className="text-sm text-black/60">I want to view my active loans and payment progress.</p>
        </button>
      </div>
    </div>
  </div>
);

const Navbar = ({ user, profile }: { user: FirebaseUser, profile: UserProfile | null }) => (
  <nav className="bg-white border-b border-black/5 px-6 py-4 flex items-center justify-between sticky top-0 z-10">
    <div className="flex items-center gap-3">
      <div className="w-10 h-10 bg-[#5A5A40] rounded-full flex items-center justify-center">
        <IndianRupee className="text-white w-5 h-5" />
      </div>
      <div>
        <h1 className="font-serif text-lg leading-none">100-Day Tracker</h1>
        <span className="text-[10px] uppercase tracking-wider text-[#5A5A40] font-bold">
          {profile?.role || 'User'}
        </span>
      </div>
    </div>
    <div className="flex items-center gap-4">
      <div className="text-right hidden sm:block">
        <p className="text-sm font-medium">{user.displayName}</p>
        <p className="text-[10px] text-black/40">{user.email}</p>
      </div>
      <button 
        onClick={logout}
        className="p-2 hover:bg-black/5 rounded-full transition-colors text-black/60"
        title="Logout"
      >
        <LogOut className="w-5 h-5" />
      </button>
    </div>
  </nav>
);

function LoanCard({ loan, onClick }: any) {
  const paidAmount = loan.amount - loan.remainingAmount;
  const progressPercent = Math.min(100, Math.max(0, (paidAmount / loan.amount) * 100));

  return (
    <button 
      onClick={onClick}
      className="w-full bg-white p-6 rounded-[24px] border border-black/5 shadow-sm hover:shadow-md transition-all text-left group"
    >
      <div className="flex justify-between items-start mb-4">
        <div>
          <h3 className="font-serif text-xl mb-1">{loan.borrowerName}</h3>
          <p className="text-xs text-black/40">{loan.borrowerEmail}</p>
        </div>
        <div className={cn(
          "px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider",
          loan.status === 'completed' ? "bg-green-100 text-green-700" : "bg-[#5A5A40]/10 text-[#5A5A40]"
        )}>
          {loan.status}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4 mb-6">
        <div>
          <p className="text-[10px] uppercase tracking-wider text-black/40 font-bold mb-1">Remaining</p>
          <p className="text-lg font-mono font-semibold text-[#5A5A40]">₹{loan.remainingAmount.toFixed(2)}</p>
        </div>
        <div>
          <p className="text-[10px] uppercase tracking-wider text-black/40 font-bold mb-1">Daily Due</p>
          <p className="text-lg font-mono font-semibold">₹{loan.dailyAmount.toFixed(2)}</p>
        </div>
      </div>
      
      <div className="space-y-2">
        <div className="flex justify-between items-end">
          <p className="text-[10px] uppercase tracking-wider text-black/40 font-bold">Loan Progress</p>
          <p className="text-[10px] font-mono font-bold text-[#5A5A40]">{progressPercent.toFixed(1)}%</p>
        </div>
        <div className="w-full bg-black/5 h-2 rounded-full overflow-hidden">
          <div 
            className="bg-[#5A5A40] h-full transition-all duration-700 ease-out" 
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        <div className="flex justify-between text-[9px] text-black/30 font-medium">
          <span>Paid: ₹{paidAmount.toFixed(2)}</span>
          <span>Total: ₹{loan.amount.toFixed(2)}</span>
        </div>
      </div>
    </button>
  );
}

const PaymentGrid = ({ loan, payments, onPay, isLender }: { 
  loan: Loan, 
  payments: Payment[], 
  onPay: (day: number, amount?: number, date?: string) => void,
  isLender: boolean
}) => {
  const [confirmingDay, setConfirmingDay] = useState<number | null>(null);
  const [manualDay, setManualDay] = useState<number | null>(null);
  const [manualAmount, setManualAmount] = useState(loan.dailyAmount.toString());
  const [manualDate, setManualDate] = useState(format(new Date(), 'yyyy-MM-dd'));

  return (
    <>
      <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
        {Array.from({ length: 100 }).map((_, i) => {
          const day = i + 1;
          const payment = payments.find(p => p.day === day);
          const isPaid = payment?.isPaid || false;
          
          return (
            <div key={day} className="flex flex-col gap-1">
              <button
                disabled={!isLender || isPaid}
                onClick={() => setConfirmingDay(day)}
                className={cn(
                  "aspect-square rounded-lg flex flex-col items-center justify-center text-[10px] transition-all border w-full",
                  isPaid 
                    ? "bg-[#5A5A40] text-white border-[#5A5A40]" 
                    : "bg-white text-black/40 border-black/5 hover:border-[#5A5A40] hover:bg-[#5A5A40]/5"
                )}
              >
                <span className="font-bold">{day}</span>
                {isPaid ? <CheckCircle2 className="w-3 h-3 mt-0.5" /> : <Circle className="w-3 h-3 mt-0.5 opacity-20" />}
              </button>
              {!isPaid && isLender && (
                <button
                  onClick={() => {
                    setManualDay(day);
                    setManualAmount(loan.dailyAmount.toString());
                  }}
                  className="text-[8px] uppercase tracking-tighter font-bold text-[#5A5A40] hover:underline"
                >
                  Manual
                </button>
              )}
            </div>
          );
        })}
      </div>

      {confirmingDay && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-[32px] p-8 shadow-2xl text-center">
            <div className="w-12 h-12 bg-[#5A5A40]/10 rounded-full flex items-center justify-center mx-auto mb-4">
              <CreditCard className="text-[#5A5A40] w-6 h-6" />
            </div>
            <h2 className="text-xl font-serif mb-2">Confirm Payment</h2>
            <p className="text-black/60 mb-6 text-sm">
              Are you sure you want to mark Day {confirmingDay} as paid for {loan.borrowerName}? This will deduct ₹{loan.dailyAmount.toFixed(2)} from the balance.
            </p>
            <div className="flex gap-3">
              <button 
                onClick={() => setConfirmingDay(null)}
                className="flex-1 py-3 rounded-full font-medium hover:bg-black/5 transition-colors"
              >
                Cancel
              </button>
              <button 
                onClick={() => {
                  onPay(confirmingDay);
                  setConfirmingDay(null);
                }}
                className="flex-1 bg-[#5A5A40] text-white py-3 rounded-full font-medium hover:bg-[#4A4A30] transition-colors shadow-md"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {manualDay && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-[32px] p-8 shadow-2xl">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 bg-[#5A5A40]/10 rounded-full flex items-center justify-center">
                <Plus className="text-[#5A5A40] w-5 h-5" />
              </div>
              <h2 className="text-xl font-serif">Manual Payment - Day {manualDay}</h2>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-black/40 mb-1.5 ml-1">Payment Amount (₹)</label>
                <input 
                  type="number" 
                  value={manualAmount}
                  onChange={e => setManualAmount(e.target.value)}
                  className="w-full bg-[#f5f5f0] border-none rounded-2xl px-4 py-3 focus:ring-2 focus:ring-[#5A5A40] transition-all"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-black/40 mb-1.5 ml-1">Payment Date</label>
                <input 
                  type="date" 
                  value={manualDate}
                  onChange={e => setManualDate(e.target.value)}
                  className="w-full bg-[#f5f5f0] border-none rounded-2xl px-4 py-3 focus:ring-2 focus:ring-[#5A5A40] transition-all"
                />
              </div>
              <div className="flex gap-3 pt-4">
                <button 
                  onClick={() => setManualDay(null)}
                  className="flex-1 py-3 rounded-full font-medium hover:bg-black/5 transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={() => {
                    onPay(manualDay, parseFloat(manualAmount), manualDate);
                    setManualDay(null);
                  }}
                  className="flex-1 bg-[#5A5A40] text-white py-3 rounded-full font-medium hover:bg-[#4A4A30] transition-colors shadow-md"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default function App() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [selectedLoan, setSelectedLoan] = useState<Loan | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newLoan, setNewLoan] = useState({ name: '', email: '', amount: '' });

  useEffect(() => {
    async function testConnection() {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error) {
        if(error instanceof Error && error.message.includes('the client is offline')) {
          console.error("Please check your Firebase configuration. ");
        }
      }
    }
    testConnection();
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        const docRef = doc(db, 'users', u.uid);
        try {
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            setProfile(docSnap.data() as UserProfile);
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.GET, `users/${u.uid}`);
        }
      } else {
        setProfile(null);
        setLoans([]);
      }
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user || !profile) return;

    const q = profile.role === 'lender' 
      ? query(collection(db, 'loans'), where('lenderId', '==', user.uid), orderBy('createdAt', 'desc'))
      : query(collection(db, 'loans'), where('borrowerEmail', '==', user.email), orderBy('createdAt', 'desc'));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loanData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Loan));
      setLoans(loanData);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'loans');
    });

    return unsubscribe;
  }, [user, profile]);

  useEffect(() => {
    if (!selectedLoan) {
      setPayments([]);
      return;
    }

    const unsubscribe = onSnapshot(
      collection(db, 'loans', selectedLoan.id, 'payments'),
      (snapshot) => {
        const paymentData = snapshot.docs.map(doc => doc.data() as Payment);
        setPayments(paymentData);
      }, (error) => {
        handleFirestoreError(error, OperationType.LIST, `loans/${selectedLoan.id}/payments`);
      }
    );

    return unsubscribe;
  }, [selectedLoan]);

  const handleRoleSelect = async (role: UserRole) => {
    if (!user) return;
    const profileData: UserProfile = {
      uid: user.uid,
      email: user.email!,
      role,
      displayName: user.displayName || 'User'
    };
    try {
      await setDoc(doc(db, 'users', user.uid), profileData);
      setProfile(profileData);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
    }
  };

  const handleAddLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newLoan.name || !newLoan.email || !newLoan.amount) return;

    const amount = parseFloat(newLoan.amount);
    const dailyAmount = amount * 0.01;

    const loanData = {
      lenderId: user.uid,
      lenderEmail: user.email,
      borrowerName: newLoan.name,
      borrowerEmail: newLoan.email.toLowerCase(),
      amount,
      dailyAmount,
      remainingAmount: amount,
      createdAt: serverTimestamp(),
      status: 'active'
    };

    try {
      await addDoc(collection(db, 'loans'), loanData);
      setNewLoan({ name: '', email: '', amount: '' });
      setShowAddForm(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'loans');
    }
  };

  const handlePayment = async (day: number, customAmount?: number, customDate?: string) => {
    if (!selectedLoan || profile?.role !== 'lender') return;

    const batch = writeBatch(db);
    const paymentRef = doc(db, 'loans', selectedLoan.id, 'payments', day.toString());
    const loanRef = doc(db, 'loans', selectedLoan.id);

    const amountToDeduct = customAmount !== undefined ? customAmount : selectedLoan.dailyAmount;

    batch.set(paymentRef, {
      day,
      isPaid: true,
      paidAt: customDate ? new Date(customDate) : serverTimestamp(),
      amount: amountToDeduct,
      isManual: customAmount !== undefined
    });

    const newRemaining = Math.max(0, selectedLoan.remainingAmount - amountToDeduct);
    batch.update(loanRef, {
      remainingAmount: newRemaining,
      status: newRemaining <= 0 ? 'completed' : 'active'
    });

    try {
      await batch.commit();
      setSelectedLoan(prev => prev ? { ...prev, remainingAmount: newRemaining } : null);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `loans/${selectedLoan.id}`);
    }
  };

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-[#f5f5f0]">
      <div className="w-12 h-12 border-4 border-[#5A5A40] border-t-transparent rounded-full animate-spin" />
    </div>
  );

  if (!user) return <AuthScreen />;
  if (!profile) return <RoleSelection onSelect={handleRoleSelect} />;

  return (
    <div className="min-h-screen bg-[#f5f5f0]">
      <Navbar user={user} profile={profile} />
      
      <main className="max-w-4xl mx-auto p-6">
        {selectedLoan ? (
          <div className="space-y-6">
            <button 
              onClick={() => setSelectedLoan(null)}
              className="flex items-center gap-2 text-[#5A5A40] font-medium hover:gap-3 transition-all"
            >
              <ArrowLeft className="w-4 h-4" /> Back to Dashboard
            </button>

            <div className="bg-white rounded-[32px] p-8 shadow-sm border border-black/5">
              <div className="flex flex-col md:flex-row justify-between gap-6 mb-8">
                <div>
                  <h2 className="text-3xl font-serif mb-1">{selectedLoan.borrowerName}</h2>
                  <p className="text-black/40">{selectedLoan.borrowerEmail}</p>
                </div>
                <div className="grid grid-cols-2 gap-8 text-right">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-black/40 font-bold mb-1">Balance</p>
                    <p className="text-2xl font-mono font-semibold">₹{selectedLoan.remainingAmount.toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-black/40 font-bold mb-1">Daily</p>
                    <p className="text-2xl font-mono font-semibold">₹{selectedLoan.dailyAmount.toFixed(2)}</p>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-xl">100-Day Payment Tracker</h3>
                  <div className="flex items-center gap-4 text-[10px] font-bold uppercase tracking-wider">
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 bg-[#5A5A40] rounded-sm" /> Paid
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 bg-white border border-black/10 rounded-sm" /> Unpaid
                    </div>
                  </div>
                </div>
                <PaymentGrid 
                  loan={selectedLoan} 
                  payments={payments} 
                  onPay={handlePayment} 
                  isLender={profile.role === 'lender'} 
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-3xl font-serif">Dashboard</h2>
                <p className="text-[#5A5A40]/60 italic">
                  {profile.role === 'lender' ? 'Manage your active loans.' : 'Track your loan progress.'}
                </p>
              </div>
              {profile.role === 'lender' && (
                <button 
                  onClick={() => setShowAddForm(true)}
                  className="bg-[#5A5A40] text-white px-6 py-3 rounded-full font-medium flex items-center gap-2 hover:bg-[#4A4A30] transition-colors shadow-sm"
                >
                  <Plus className="w-4 h-4" /> Add Borrower
                </button>
              )}
            </div>

            {loans.length === 0 ? (
              <div className="bg-white rounded-[32px] p-12 text-center border border-black/5">
                <div className="w-16 h-16 bg-black/5 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Calendar className="text-black/20 w-8 h-8" />
                </div>
                <h3 className="text-xl font-serif mb-2">No active loans found</h3>
                <p className="text-black/40 max-w-xs mx-auto">
                  {profile.role === 'lender' 
                    ? 'Start by adding a borrower to track their 100-day payment cycle.' 
                    : 'You don\'t have any active loans assigned to your email yet.'}
                </p>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-6">
                {loans.map(loan => (
                  <LoanCard key={loan.id} loan={loan} onClick={() => setSelectedLoan(loan)} />
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Add Loan Modal */}
      {showAddForm && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-[32px] p-8 shadow-2xl">
            <h2 className="text-2xl font-serif mb-6">New Loan Details</h2>
            <form onSubmit={handleAddLoan} className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-black/40 mb-1.5 ml-1">Borrower Name</label>
                <input 
                  type="text" 
                  required
                  value={newLoan.name}
                  onChange={e => setNewLoan({...newLoan, name: e.target.value})}
                  className="w-full bg-[#f5f5f0] border-none rounded-2xl px-4 py-3 focus:ring-2 focus:ring-[#5A5A40] transition-all"
                  placeholder="John Doe"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-black/40 mb-1.5 ml-1">Borrower Gmail</label>
                <input 
                  type="email" 
                  required
                  value={newLoan.email}
                  onChange={e => setNewLoan({...newLoan, email: e.target.value})}
                  className="w-full bg-[#f5f5f0] border-none rounded-2xl px-4 py-3 focus:ring-2 focus:ring-[#5A5A40] transition-all"
                  placeholder="john@gmail.com"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-black/40 mb-1.5 ml-1">Loan Amount (₹)</label>
                <input 
                  type="number" 
                  required
                  value={newLoan.amount}
                  onChange={e => setNewLoan({...newLoan, amount: e.target.value})}
                  className="w-full bg-[#f5f5f0] border-none rounded-2xl px-4 py-3 focus:ring-2 focus:ring-[#5A5A40] transition-all"
                  placeholder="1000"
                />
                <p className="text-[10px] text-[#5A5A40] mt-2 ml-1 italic">Daily payment will be 1% (₹{(parseFloat(newLoan.amount || '0') * 0.01).toFixed(2)})</p>
              </div>
              <div className="flex gap-3 pt-4">
                <button 
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="flex-1 py-4 rounded-full font-medium hover:bg-black/5 transition-colors"
                >
                  Cancel
                </button>
                <button 
                  type="submit"
                  className="flex-1 bg-[#5A5A40] text-white py-4 rounded-full font-medium hover:bg-[#4A4A30] transition-colors shadow-md"
                >
                  Create Loan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

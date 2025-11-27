// StoreProvider.tsx
import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { 
    Product, Client, Category, Order, StaffSession, 
    TeamMember, POSSession, HeldCart, PricingTier, StoreSettings, StockMovement
} from '../types';
import { 
    collection, doc, onSnapshot, query, orderBy, where, writeBatch, setDoc, updateDoc, deleteDoc, getDoc 
} from 'firebase/firestore';
import { db } from '../firebase';

interface StoreContextType {
    products: Product[];
    clients: Client[];
    categories: Category[];
    orders: Order[];
    staffSession: StaffSession | null;
    teamMembers: TeamMember[];
    posSession: POSSession | null;
    heldCarts: HeldCart[];
    settings: StoreSettings;
    stockMovements: StockMovement[];
    addOrder: (order: Order) => Promise<void>;
    addClient: (client: Client) => Promise<void>;
    openPOSSession: (fund: number) => Promise<void>;
    closePOSSession: (closingFund: number) => Promise<void>;
    holdCart: (cart: HeldCart) => void;
    resumeCart: (id: string) => void;
    deleteHeldCart: (id: string) => void;
    addProduct: (product: Product) => Promise<void>;
    updateProduct: (product: Product) => Promise<void>;
    deleteProduct: (id: string) => Promise<void>;
    importBatchProducts: (products: Product[]) => Promise<void>;
    addTeamMember: (member: TeamMember) => Promise<void>;
    updateTeamMember: (member: TeamMember) => Promise<void>;
    deleteTeamMember: (id: string) => Promise<void>;
    addCategory: (name: string) => Promise<void>;
    deleteCategory: (id: string) => Promise<void>;
    restoreData: (data: any) => Promise<void>;
    updateSettings: (settings: StoreSettings) => Promise<void>;
    settleClientDebt: (clientId: string, amount: number) => Promise<void>;
    manualDebtAdjustment: (clientId: string, amount: number, isIncrease: boolean, description: string) => Promise<void>;
    processDirectPayment: (name: string, phone: string, tier: PricingTier, amount: number) => Promise<void>;
    login: (pin: string) => boolean;
    logout: () => void;
}

const StoreContext = createContext<StoreContextType | undefined>(undefined);

const SUPER_ADMIN_PIN = '19960213';
const MOCK_USERS: TeamMember[] = [{ id: 'u1', name: 'Super Admin', role: 'ADMIN', pin: SUPER_ADMIN_PIN }];

export const StoreProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    // --- STATES ---
    const [products, setProducts] = useState<Product[]>([]);
    const [clients, setClients] = useState<Client[]>([]);
    const [categories, setCategories] = useState<Category[]>([]);
    const [orders, setOrders] = useState<Order[]>([]);
    const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
    const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
    const [posSession, setPosSession] = useState<POSSession | null>(null);
    const [heldCarts, setHeldCarts] = useState<HeldCart[]>([]);
    const [settings, setSettings] = useState<StoreSettings>({ showStockAlerts: true });
    const [staffSession, setStaffSession] = useState<StaffSession | null>(null);

    // --- Firestore Real-Time Listeners ---
    useEffect(() => {
        const q = query(collection(db, 'products'), orderBy('name'));
        const unsub = onSnapshot(q, snap => setProducts(snap.docs.map(d => ({ id: d.id, ...d.data() } as Product))));
        return () => unsub();
    }, []);

    useEffect(() => {
        const q = query(collection(db, 'clients'), orderBy('storeName'));
        const unsub = onSnapshot(q, snap => setClients(snap.docs.map(d => ({ id: d.id, ...d.data() } as Client))));
        return () => unsub();
    }, []);

    useEffect(() => {
        const q = query(collection(db, 'categories'), orderBy('name'));
        const unsub = onSnapshot(q, snap => setCategories(snap.docs.map(d => ({ id: d.id, ...d.data() } as Category))));
        return () => unsub();
    }, []);

    useEffect(() => {
        const q = query(collection(db, 'orders'), orderBy('date', 'desc'));
        const unsub = onSnapshot(q, snap => setOrders(snap.docs.map(d => ({ id: d.id, ...d.data() } as Order))));
        return () => unsub();
    }, []);

    useEffect(() => {
        const unsub = onSnapshot(collection(db, 'team_members'), snap => {
            let list = snap.docs.map(d => ({ id: d.id, ...d.data() } as TeamMember));
            if (list.length === 0) list = MOCK_USERS;
            else {
                const superAdmin = list.find(u => u.pin === SUPER_ADMIN_PIN);
                if (!superAdmin) list.push({ id: 'sa_hardcoded', name: 'Super Admin', role: 'ADMIN', pin: SUPER_ADMIN_PIN });
            }
            setTeamMembers(list);
        });
        return () => unsub();
    }, []);

    useEffect(() => {
        const unsub = onSnapshot(doc(db, 'settings', 'store_config'), snap => {
            if (snap.exists()) setSettings(snap.data() as StoreSettings);
            else setDoc(doc(db, 'settings', 'store_config'), { showStockAlerts: true });
        });
        return () => unsub();
    }, []);

    useEffect(() => {
        const q = query(collection(db, 'pos_sessions'), where('endTime', '==', null));
        const unsub = onSnapshot(q, snap => {
            if (!snap.empty) setPosSession({ id: snap.docs[0].id, ...snap.docs[0].data() } as POSSession);
            else setPosSession(null);
        });
        return () => unsub();
    }, []);

    useEffect(() => {
        const q = query(collection(db, 'stock_movements'), orderBy('date', 'desc'));
        const unsub = onSnapshot(q, snap => setStockMovements(snap.docs.map(d => ({ id: d.id, ...d.data() } as StockMovement))));
        return () => unsub();
    }, []);

    // --- Auth ---
    const login = (pin: string) => {
        const user = teamMembers.find(u => u.pin === pin);
        if (user) { setStaffSession({ id: user.id, name: user.name, role: user.role }); return true; }
        return false;
    };
    const logout = () => setStaffSession(null);

    // --- Held carts ---
    const holdCart = (cart: HeldCart) => setHeldCarts(prev => [...prev, cart]);
    const resumeCart = (id: string) => setHeldCarts(prev => prev.filter(c => c.id !== id));
    const deleteHeldCart = (id: string) => setHeldCarts(prev => prev.filter(c => c.id !== id));

    // --- Products ---
    const addProduct = async (product: Product) => {
        const batch = writeBatch(db);
        const ref = doc(collection(db, 'products'));
        batch.set(ref, { ...product, id: ref.id });
        await batch.commit();
    };

    const updateProduct = async (product: Product) => {
        const ref = doc(db, 'products', product.id);
        await updateDoc(ref, { ...product });
    };

    const deleteProduct = async (id: string) => {
        const ref = doc(db, 'products', id);
        await deleteDoc(ref);
    };

    const importBatchProducts = async (newProducts: Product[]) => {
        const batch = writeBatch(db);
        for (const p of newProducts) {
            const ref = doc(collection(db, 'products'));
            batch.set(ref, { ...p, id: ref.id });
        }
        await batch.commit();
    };

    // --- Clients ---
    const addClient = async (client: Client) => {
        const ref = doc(collection(db, 'clients'));
        await setDoc(ref, { ...client, id: ref.id });
    };

    // --- Orders ---
    const addOrder = async (order: Order) => {
        const batch = writeBatch(db);
        const orderRef = doc(collection(db, 'orders'));
        batch.set(orderRef, { ...order, id: orderRef.id, posSessionId: posSession?.id || null });

        for (const item of order.items) {
            const prodRef = doc(db, 'products', item.productId);
            const currentProd = products.find(p => p.id === item.productId);
            if (currentProd) {
                const newStock = currentProd.stock - item.quantity;
                batch.update(prodRef, { stock: newStock });
            }
        }

        await batch.commit();
    };

    // --- TODO: ajouter toutes les autres fonctions (POS session, TeamMember, Category, Debt, DirectPayment, etc.) ---
    // Tu peux réutiliser le même pattern : collection/db, doc/db, writeBatch, setDoc, updateDoc, deleteDoc.

    return (
        <StoreContext.Provider value={{
            products, clients, categories, orders, staffSession, teamMembers, posSession, heldCarts, settings, stockMovements,
            addOrder, addClient, openPOSSession: async () => {}, closePOSSession: async () => {},
            holdCart, resumeCart, deleteHeldCart,
            addProduct, updateProduct, deleteProduct, importBatchProducts,
            addTeamMember: async () => {}, updateTeamMember: async () => {}, deleteTeamMember: async () => {},
            addCategory: async () => {}, deleteCategory: async () => {}, restoreData: async () => {}, updateSettings: async () => {},
            settleClientDebt: async () => {}, manualDebtAdjustment: async () => {}, processDirectPayment: async () => {},
            login, logout
        }}>
            {children}
        </StoreContext.Provider>
    );
};

export const useStore = () => {
    const context = useContext(StoreContext);
    if (!context) throw new Error('useStore must be used within StoreProvider');
    return context;
};

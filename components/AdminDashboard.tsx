
import React, { useState, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { 
    LayoutGrid, Users, Settings, LogOut, ArrowLeft, 
    TrendingUp, AlertTriangle, Package, DollarSign,
    Plus, Trash2, Shield, Download, Upload, Key, Save,
    Search, FileUp, FileDown, Edit, X, Receipt, History,
    Filter, Image as ImageIcon, Menu, CreditCard, Banknote, FileText, ClipboardList,
    Database, ToggleLeft, ToggleRight, List
} from 'lucide-react';
import { formatPrice, addImageFallback, fileToBase64, getTierLabel, getTierStyle } from '../utils/helpers';
import { TeamMember, Product, PricingTier, Client } from '../types';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';

const AdminDashboard: React.FC = () => {
    const navigate = useNavigate();
    const { 
        products, orders, clients, categories, teamMembers, settings, stockMovements,
        addTeamMember, updateTeamMember, deleteTeamMember, restoreData, updateSettings,
        addProduct, updateProduct, deleteProduct, importBatchProducts, addCategory, deleteCategory,
        staffSession, logout, settleClientDebt, manualDebtAdjustment, processDirectPayment
    } = useStore();

    const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'STOCK' | 'TEAM' | 'SETTINGS' | 'HISTORY' | 'DEBTS'>('OVERVIEW');
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    
    // --- USER MANAGEMENT STATE ---
    const [showUserModal, setShowUserModal] = useState(false);
    const [newUser, setNewUser] = useState<Partial<TeamMember>>({ role: 'STAFF' });
    const [newPin, setNewPin] = useState('');
    
    // --- STOCK MANAGEMENT STATE ---
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('Tout');
    const [showProductModal, setShowProductModal] = useState(false);
    const [editingProduct, setEditingProduct] = useState<Product | null>(null);
    const [productForm, setProductForm] = useState<Partial<Product>>({});
    const [filterLowStock, setFilterLowStock] = useState(false);
    const [showCategoryModal, setShowCategoryModal] = useState(false);
    const [newCategoryName, setNewCategoryName] = useState('');
    const [showStockHistory, setShowStockHistory] = useState(false);
    
    // --- HISTORY STATE ---
    const [historySearch, setHistorySearch] = useState('');

    // --- DEBTS STATE ---
    const [showSettleModal, setShowSettleModal] = useState(false);
    const [showManualDebtModal, setShowManualDebtModal] = useState(false);
    const [selectedDebtor, setSelectedDebtor] = useState<Client | null>(null);
    const [settleAmount, setSettleAmount] = useState<number>(0);
    const [manualDebtForm, setManualDebtForm] = useState({
        name: '',
        phone: '',
        tier: PricingTier.RETAIL,
        amount: 0,
        isIncrease: true,
        description: ''
    });

    // --- FILE REFS ---
    const backupInputRef = useRef<HTMLInputElement>(null);
    const stockImportInputRef = useRef<HTMLInputElement>(null);
    const imageInputRef = useRef<HTMLInputElement>(null);

    // --- COMPUTED STATS ---
    const stats = useMemo(() => {
        const totalRevenue = orders.reduce((sum, o) => sum + o.totalAmount, 0);
        const lowStockItems = products.filter(p => p.stock <= 5).length;
        const totalStockValue = products.reduce((sum, p) => sum + (p.prices.RETAIL * p.stock), 0);
        
        const productSales = new Map<string, number>();
        orders.forEach(o => {
            o.items.forEach(i => {
                const current = productSales.get(i.productId) || 0;
                productSales.set(i.productId, current + i.quantity);
            });
        });
        
        const topProducts = Array.from(productSales.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([pid, qty]) => {
                const product = products.find(p => p.id === pid);
                return product ? { ...product, soldQty: qty } : null;
            })
            .filter(Boolean);

        const totalDebt = clients.reduce((sum, c) => sum + c.totalDebt, 0);

        return { totalRevenue, lowStockItems, totalStockValue, topProducts, totalDebt };
    }, [orders, products, clients]);

    // --- COMPUTED PRODUCTS ---
    const filteredProducts = useMemo(() => {
        return products.filter(p => {
            const matchesCat = selectedCategory === 'Tout' || p.category === selectedCategory;
            const matchesSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                                  p.internalCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                                  p.barcode?.includes(searchTerm);
            const matchesStock = filterLowStock ? p.stock <= 5 : true;
            return matchesCat && matchesSearch && matchesStock;
        });
    }, [products, selectedCategory, searchTerm, filterLowStock]);

    // --- COMPUTED ORDERS (HISTORY) ---
    const filteredOrders = useMemo(() => {
        return orders.filter(o => 
            o.id.toLowerCase().includes(historySearch.toLowerCase()) ||
            o.clientName.toLowerCase().includes(historySearch.toLowerCase())
        ).sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [orders, historySearch]);

    // --- ACTIONS: USER ---
    const handleAddUser = () => {
        if (!newUser.name || !newUser.pin) return alert("Nom et PIN requis");
        if (newUser.pin.length < 8) return alert("Le PIN doit faire 8 caractères minimum");
        
        addTeamMember({
            id: `user_${Date.now()}`,
            name: newUser.name,
            pin: newUser.pin,
            role: newUser.role as 'ADMIN' | 'STAFF'
        });
        setShowUserModal(false);
        setNewUser({ role: 'STAFF', name: '', pin: '' });
    };

    const handleUpdatePin = () => {
        if (newPin.length < 8) return alert("Le PIN doit faire 8 caractères minimum");
        const currentUser = teamMembers.find(u => u.id === staffSession?.id);
        if (currentUser) {
            updateTeamMember({ ...currentUser, pin: newPin });
            alert("Votre code PIN a été mis à jour avec succès.");
            setNewPin('');
        }
    };

    // --- ACTIONS: DATA BACKUP ---
    const handleExportData = () => {
        const data = {
            products,
            clients,
            categories,
            orders,
            teamMembers,
            settings,
            exportDate: new Date().toISOString()
        };
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `proelec_backup_${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    const handleImportData = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        
        if (!window.confirm("ATTENTION : Cette action va remplacer/fusionner les données actuelles. Assurez-vous d'avoir une sauvegarde. Continuer ?")) {
             e.target.value = '';
             return;
        }

        const reader = new FileReader();
        reader.onload = (evt) => {
            try {
                const data = JSON.parse(evt.target?.result as string);
                restoreData(data);
                alert("Données restaurées avec succès !");
            } catch (error) {
                alert("Erreur lors de la lecture du fichier JSON.");
            }
        };
        reader.readAsText(file);
        e.target.value = '';
    };

    // --- ACTIONS: STOCK ---
    const handleEditProduct = (p: Product) => {
        setEditingProduct(p);
        setProductForm({ ...p });
        setShowProductModal(true);
    };

    const handleDeleteProduct = (id: string) => {
        if (window.confirm("Supprimer ce produit définitivement ?")) {
            deleteProduct(id);
        }
    };
  
    const handleCreateProduct = () => {
        setEditingProduct(null);
        setProductForm({
            category: categories[0]?.name || 'Electricité',
            brand: 'Energical',
            stock: 0,
            prices: { [PricingTier.RETAIL]: 0, [PricingTier.WHOLESALE]: 0, [PricingTier.VIP]: 0 },
            image: 'https://picsum.photos/200'
        });
        setShowProductModal(true);
    };
  
    const saveProduct = () => {
        if (!productForm.name || !productForm.internalCode) return alert("Nom et Référence requis");
        
        const newProduct: Product = {
            id: editingProduct ? editingProduct.id : `p_${Date.now()}`,
            name: productForm.name!,
            internalCode: productForm.internalCode!,
            barcode: productForm.barcode || '',
            brand: productForm.brand || '',
            category: productForm.category || categories[0]?.name,
            description: productForm.description || '',
            stock: Number(productForm.stock) || 0,
            image: productForm.image || '',
            prices: productForm.prices as Record<PricingTier, number>
        };
  
        if (editingProduct) {
            updateProduct(newProduct);
        } else {
            addProduct(newProduct);
        }
        setShowProductModal(false);
    };

    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        
        try {
            const base64 = await fileToBase64(file);
            setProductForm(prev => ({ ...prev, image: base64 }));
        } catch (error) {
            console.error("Image upload failed", error);
            alert("Erreur lors du chargement de l'image.");
        }
    };

    const handleAddCategory = () => {
        if (!newCategoryName.trim()) return;
        addCategory(newCategoryName.trim());
        setNewCategoryName('');
    };

    const handleStockExport = () => {
        const exportData = products.map(p => ({
            ID: p.id,
            Nom: p.name,
            Référence: p.internalCode,
            Marque: p.brand || '',
            Catégorie: p.category,
            Description: p.description || '',
            CodeBarre: p.barcode,
            Stock: p.stock,
            'Prix Détail': p.prices[PricingTier.RETAIL],
            'Prix Semi-Gros': p.prices[PricingTier.WHOLESALE],
            'Prix Gros': p.prices[PricingTier.VIP],
            'Image URL': p.image
        }));
  
        const ws = XLSX.utils.json_to_sheet(exportData);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Produits");
        XLSX.writeFile(wb, "proelec_stock_complet.xlsx");
    };

    const handleStockImportChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
  
        const reader = new FileReader();
  
        reader.onload = (evt) => {
            const data = evt.target?.result;
            if (!data) return;
             if (file.name.endsWith('.csv')) {
                Papa.parse(data as string, { header: true, skipEmptyLines: true, complete: (results) => importBatchProducts(processStockData(results.data)) });
            } else {
                const workbook = XLSX.read(data, { type: 'binary' });
                importBatchProducts(processStockData(XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]])));
            }
        };
        if (file.name.endsWith('.csv')) reader.readAsText(file); else reader.readAsBinaryString(file);
        e.target.value = '';
    };

    const processStockData = (data: any[]) => {
         return data.map((row: any) => ({
             id: row.ID || `p_${Date.now()}_${Math.random()}`,
             name: row['Nom'] || row['Name'] || 'Inconnu',
             internalCode: row['Référence'] || row['InternalCode'] || 'GEN-'+Date.now(),
             stock: Number(row['Stock']) || 0,
             prices: { [PricingTier.RETAIL]: Number(row['Prix Détail'])||0, [PricingTier.WHOLESALE]: Number(row['Prix Semi-Gros'])||0, [PricingTier.VIP]: Number(row['Prix Gros'])||0 },
             category: row['Catégorie'] || 'Import',
             brand: row['Marque'] || '', barcode: row['CodeBarre'] || '', image: row['Image URL'] || ''
         })) as Product[];
    };

    // --- DEBT MANAGEMENT ---
    const handleOpenSettleModal = (client: Client) => {
        setSelectedDebtor(client);
        setSettleAmount(client.totalDebt);
        setShowSettleModal(true);
    };

    const handleSettleDebt = () => {
        if (!selectedDebtor) return;
        if (settleAmount <= 0) return alert("Montant invalide");
        settleClientDebt(selectedDebtor.id, settleAmount);
        setShowSettleModal(false);
        setSelectedDebtor(null);
    };

    const handleManualDebtBlur = () => {
        // Auto-fill phone logic
        const found = clients.find(c => c.phone.replace(/\s/g,'') === manualDebtForm.phone.replace(/\s/g,''));
        if (found) {
            setManualDebtForm(prev => ({
                ...prev,
                name: found.storeName,
                tier: found.tier
            }));
        }
    };

    const handleSaveManualDebt = () => {
        // Logic: if it's an Increase (Adding Debt), it's a Manual Adjustment via Context
        // If it's a Decrease (Payment), we can use the DirectPayment logic for auto-creation
        if (!manualDebtForm.name || !manualDebtForm.phone || manualDebtForm.amount <= 0 || !manualDebtForm.description) return alert("Champs incomplets");
        
        if (!manualDebtForm.isIncrease) {
             // It's a payment/versement
             processDirectPayment(manualDebtForm.name, manualDebtForm.phone, manualDebtForm.tier, manualDebtForm.amount);
        } else {
             // It's adding debt manually. We need a Client ID. 
             // If client doesn't exist, we must create them first.
             let targetClientId = '';
             const existing = clients.find(c => c.phone.replace(/\s/g,'') === manualDebtForm.phone.replace(/\s/g,''));
             
             if (existing) {
                 targetClientId = existing.id;
             } else {
                 // Create client on fly? Only if we have the AddClient function exposed or reproduce logic. 
                 // Context exposes manualDebtAdjustment which takes an ID. 
                 // We need to implement create logic here or use a helper.
                 // For safety in Admin, let's alert if client doesn't exist for DEBT increase.
                 alert("Pour AJOUTER une dette, le client doit exister. Veuillez créer le client ou utiliser son numéro exact.");
                 return;
             }
             manualDebtAdjustment(targetClientId, manualDebtForm.amount, true, manualDebtForm.description);
        }

        setShowManualDebtModal(false);
        setManualDebtForm({ name: '', phone: '', tier: PricingTier.RETAIL, amount: 0, isIncrease: true, description: '' });
    };

    const NavButton = ({ tab, label, icon: Icon }: any) => (
        <button 
            onClick={() => { setActiveTab(tab); setMobileMenuOpen(false); }}
            className={`w-full flex items-center gap-3 p-3 rounded-xl transition ${activeTab === tab ? 'bg-blue-600 text-white' : 'text-slate-400 hover:bg-slate-800'}`}
        >
            <Icon className="w-5 h-5" />
            <span className="font-bold">{label}</span>
        </button>
    );

    return (
        <div className="min-h-screen bg-slate-100 flex font-roboto flex-col md:flex-row">
            <input type="file" ref={backupInputRef} className="hidden" accept="application/json" onChange={handleImportData} />
             <input type="file" ref={stockImportInputRef} className="hidden" accept=".csv, .xlsx, .xls" onChange={handleStockImportChange} />

            {/* MOBILE HEADER */}
            <div className="md:hidden bg-slate-900 text-white p-4 flex justify-between items-center z-50">
                <span className="font-black">ADMIN<span className="text-blue-500">PRO</span></span>
                <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)}><Menu /></button>
            </div>

            {/* SIDEBAR */}
            <div className={`
                fixed inset-0 bg-slate-900 text-white flex flex-col z-40 transition-transform duration-300 transform 
                ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}
                md:relative md:translate-x-0 md:w-64 md:flex
            `}>
                <div className="p-6 border-b border-slate-800 hidden md:block">
                    <h1 className="text-2xl font-black tracking-tight">ADMIN<span className="text-blue-500">PRO</span></h1>
                    <p className="text-xs text-slate-400 mt-1">Super Admin ID: 19960213</p>
                </div>

                <nav className="flex-1 p-4 space-y-2 mt-16 md:mt-0">
                    <NavButton tab="OVERVIEW" label="Vue d'ensemble" icon={LayoutGrid} />
                    <NavButton tab="STOCK" label="Gestion Stock" icon={Package} />
                    <NavButton tab="DEBTS" label="Dettes & Crédits" icon={CreditCard} />
                    <NavButton tab="HISTORY" label="Historique" icon={History} />
                    <NavButton tab="TEAM" label="Équipe & Accès" icon={Users} />
                    <NavButton tab="SETTINGS" label="Paramètres" icon={Settings} />
                </nav>

                <div className="p-4 border-t border-slate-800">
                    <button onClick={() => navigate('/')} className="w-full flex items-center gap-2 text-sm text-slate-400 hover:text-white mb-4">
                        <ArrowLeft className="w-4 h-4"/> Retour Accueil
                    </button>
                    <button onClick={() => { logout(); navigate('/login'); }} className="w-full flex items-center gap-2 p-3 bg-red-900/30 text-red-400 rounded-xl hover:bg-red-900/50 transition justify-center font-bold">
                        <LogOut className="w-4 h-4"/> Déconnexion
                    </button>
                </div>
            </div>

            {/* MAIN CONTENT */}
            <div className="flex-1 overflow-y-auto h-[calc(100vh-60px)] md:h-screen">
                {/* Header */}
                <header className="bg-white shadow-sm p-4 md:p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <h2 className="text-xl md:text-2xl font-bold text-slate-800">
                        {activeTab === 'OVERVIEW' && "Tableau de Bord"}
                        {activeTab === 'STOCK' && "Gestion du Stock"}
                        {activeTab === 'HISTORY' && "Historique des Ventes"}
                        {activeTab === 'DEBTS' && "Gestion des Dettes"}
                        {activeTab === 'TEAM' && "Gestion des Agents"}
                        {activeTab === 'SETTINGS' && "Configuration Magasin"}
                    </h2>
                    <div className="flex items-center gap-3">
                        <div className="text-right">
                            <p className="font-bold text-slate-900">{staffSession?.name}</p>
                            <span className="text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded font-bold">ADMINISTRATEUR</span>
                        </div>
                        <div className="w-10 h-10 bg-purple-600 rounded-full flex items-center justify-center text-white font-bold">
                            {staffSession?.name.charAt(0)}
                        </div>
                    </div>
                </header>

                <main className="p-4 md:p-8">
                    {/* ... OVERVIEW ... */}
                    {activeTab === 'OVERVIEW' && (
                        <div className="space-y-8">
                             <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                                {/* ... Stats Cards ... */}
                                <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                                    <div className="flex justify-between items-start mb-4">
                                        <div className="p-3 bg-green-100 text-green-600 rounded-xl"><DollarSign className="w-6 h-6"/></div>
                                        <span className="text-xs font-bold text-green-600 bg-green-50 px-2 py-1 rounded">+12%</span>
                                    </div>
                                    <p className="text-slate-500 text-sm font-medium">CA Total</p>
                                    <h3 className="text-2xl md:text-3xl font-black text-slate-800">{formatPrice(stats.totalRevenue)}</h3>
                                </div>
                                <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 cursor-pointer" onClick={() => setActiveTab('DEBTS')}>
                                    <div className="flex justify-between items-start mb-4">
                                        <div className="p-3 bg-purple-100 text-purple-600 rounded-xl"><CreditCard className="w-6 h-6"/></div>
                                        {stats.totalDebt > 0 && <span className="text-xs font-bold text-red-600 bg-red-50 px-2 py-1 rounded">Actif</span>}
                                    </div>
                                    <p className="text-slate-500 text-sm font-medium">Dettes Clients</p>
                                    <h3 className="text-2xl md:text-3xl font-black text-red-600">{formatPrice(stats.totalDebt)}</h3>
                                </div>
                                {/* ... Other cards ... */}
                            </div>
                        </div>
                    )}

                    {activeTab === 'DEBTS' && (
                        <div className="space-y-6">
                              <div className="flex flex-col md:flex-row gap-4 justify-between items-start md:items-center bg-red-50 border border-red-100 p-6 rounded-2xl">
                                 <div>
                                     <h3 className="text-red-900 font-bold text-lg">Dettes Clients Totales</h3>
                                     <p className="text-red-700 text-sm">Montant total à recouvrer auprès des clients</p>
                                 </div>
                                 <div className="flex gap-4 items-center">
                                    <button onClick={() => { setManualDebtForm({name: '', phone: '', tier: PricingTier.RETAIL, amount: 0, isIncrease: true, description: ''}); setShowManualDebtModal(true); }} className="bg-white text-red-600 border border-red-200 hover:bg-red-100 px-4 py-3 rounded-xl font-bold flex items-center gap-2 shadow-sm transition">
                                        <Plus className="w-5 h-5"/> Ajustement / Nouvelle Dette
                                    </button>
                                    <div className="text-3xl font-black text-red-700">{formatPrice(stats.totalDebt)}</div>
                                 </div>
                             </div>
                             <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                                <table className="w-full text-left">
                                    <thead className="bg-slate-50 text-slate-600 text-xs uppercase font-bold border-b border-slate-200">
                                        <tr><th className="p-4">Client</th><th className="p-4">Type</th><th className="p-4">Dette</th><th className="p-4">Action</th></tr>
                                    </thead>
                                    <tbody>
                                        {clients.filter(c => c.totalDebt > 0).map(client => (
                                            <tr key={client.id} className="hover:bg-slate-50 border-b border-slate-50">
                                                <td className="p-4 font-bold">
                                                    <div>{client.storeName}</div>
                                                    <div className="text-xs text-slate-400 font-normal">{client.phone}</div>
                                                </td>
                                                <td className="p-4">
                                                    <span className={`px-2 py-1 rounded text-xs font-bold border ${getTierStyle(client.tier)}`}>
                                                        {getTierLabel(client.tier)}
                                                    </span>
                                                </td>
                                                <td className="p-4 font-black text-red-600">{formatPrice(client.totalDebt)}</td>
                                                <td className="p-4"><button onClick={() => handleOpenSettleModal(client)} className="bg-green-100 text-green-700 px-3 py-1 rounded text-xs font-bold">Encaisser</button></td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                             </div>
                        </div>
                    )}
                    
                    {/* ... STOCK TAB ... */}
                    {activeTab === 'STOCK' && (
                        <div className="space-y-6">
                            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden overflow-x-auto">
                                <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row justify-between items-start md:items-center bg-slate-50 gap-4">
                                    <h3 className="font-bold text-lg text-slate-800 flex items-center gap-2">
                                        <Package className="w-5 h-5 text-orange-600"/> Gestion du Stock
                                    </h3>
                                    <div className="flex flex-wrap gap-2">
                                        <button onClick={() => setShowStockHistory(true)} className="bg-white text-blue-600 border border-blue-200 hover:bg-blue-50 px-3 py-2 rounded-lg font-bold flex items-center gap-2 transition text-sm">
                                            <ClipboardList className="w-4 h-4" /> Historique Mouvements
                                        </button>
                                        <button onClick={() => setShowCategoryModal(true)} className="bg-white text-slate-600 border border-slate-300 hover:bg-slate-50 px-3 py-2 rounded-lg font-bold flex items-center gap-2 transition text-sm">
                                            <List className="w-4 h-4" /> Catégories
                                        </button>
                                        <button onClick={() => stockImportInputRef.current?.click()} className="bg-white text-slate-600 border border-slate-300 hover:bg-slate-50 px-3 py-2 rounded-lg font-bold flex items-center gap-2 transition text-sm">
                                            <FileUp className="w-4 h-4" /> Import
                                        </button>
                                        <button onClick={handleStockExport} className="bg-white text-slate-600 border border-slate-300 hover:bg-slate-50 px-3 py-2 rounded-lg font-bold flex items-center gap-2 transition text-sm">
                                            <FileDown className="w-4 h-4" /> Export
                                        </button>
                                        <button onClick={handleCreateProduct} className="bg-orange-600 hover:bg-orange-700 text-white px-4 py-2 rounded-lg font-bold flex items-center gap-2 shadow-lg transition">
                                            <Plus className="w-5 h-5" /> Nouveau
                                        </button>
                                    </div>
                                </div>
                                <div className="p-4 bg-slate-50 border-b flex flex-wrap gap-4 items-center">
                                    <div className="relative flex-1 min-w-[200px]">
                                        <Search className="absolute left-3 top-2.5 text-slate-400 w-5 h-5" />
                                        <input 
                                            className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 font-bold text-slate-700" 
                                            placeholder="Rechercher produit..." 
                                            value={searchTerm} 
                                            onChange={e => setSearchTerm(e.target.value)} 
                                        />
                                    </div>
                                    <select className="p-2 border rounded-lg bg-white text-slate-700 font-bold" value={selectedCategory} onChange={e => setSelectedCategory(e.target.value)}>
                                        <option value="Tout">Toutes Catégories</option>
                                        {categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                                    </select>
                                    <button onClick={() => setFilterLowStock(!filterLowStock)} className={`p-2 rounded-lg font-bold flex items-center gap-2 transition ${filterLowStock ? 'bg-red-600 text-white shadow-md' : 'bg-white text-slate-500 border border-slate-200'}`}>
                                        <AlertTriangle className="w-5 h-5" /> Ruptures
                                    </button>
                                </div>
                                <table className="w-full text-left min-w-[800px]">
                                  <thead className="bg-slate-50 text-slate-600 text-xs uppercase font-bold border-b border-slate-200">
                                      <tr>
                                          <th className="p-4">Produit</th>
                                          <th className="p-4">Catégorie</th>
                                          <th className="p-4 text-center">Stock</th>
                                          <th className="p-4 text-right">Prix (Détail)</th>
                                          <th className="p-4 text-center">Action</th>
                                      </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100">
                                      {filteredProducts.map(p => (
                                          <tr key={p.id} className="hover:bg-slate-50 group transition">
                                              <td className="p-4">
                                                  <div className="flex items-center gap-3">
                                                      <div className="w-10 h-10 bg-white border rounded p-1"><img src={p.image} className="w-full h-full object-contain" onError={addImageFallback}/></div>
                                                      <div>
                                                          <div className="font-bold text-slate-800 text-sm line-clamp-1">{p.name}</div>
                                                          <div className="text-[10px] text-slate-400 font-mono">{p.internalCode} {p.brand ? `- ${p.brand}` : ''}</div>
                                                      </div>
                                                  </div>
                                              </td>
                                              <td className="p-4"><span className="px-2 py-1 bg-slate-100 rounded text-xs font-bold text-slate-600">{p.category}</span></td>
                                              <td className="p-4 text-center"><span className={`font-bold px-3 py-1 rounded-full text-xs ${settings.showStockAlerts && p.stock <= 5 ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'}`}>{p.stock}</span></td>
                                              <td className="p-4 text-right font-bold text-slate-700">{formatPrice(p.prices[PricingTier.RETAIL])}</td>
                                              <td className="p-4 text-center">
                                                  <div className="flex justify-center gap-2">
                                                      <button onClick={() => handleEditProduct(p)} className="p-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100"><Edit className="w-4 h-4"/></button>
                                                      <button onClick={() => handleDeleteProduct(p.id)} className="p-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-100"><Trash2 className="w-4 h-4"/></button>
                                                  </div>
                                              </td>
                                          </tr>
                                      ))}
                                  </tbody>
                                </table>
                             </div>
                        </div>
                    )}

                    {/* ... TEAM TAB (unchanged) ... */}
                    {activeTab === 'TEAM' && (
                        <div className="space-y-6">
                            {/* ... Team Content ... */}
                             <div className="flex flex-col md:flex-row justify-between items-center bg-blue-50 p-6 rounded-2xl border border-blue-100 gap-4">
                                <div>
                                    <h3 className="font-bold text-blue-900 text-lg">Membres de l'équipe</h3>
                                    <p className="text-blue-600 text-sm">Super Admin (Code: 19960213) ne peut pas être modifié.</p>
                                </div>
                                <button onClick={() => setShowUserModal(true)} className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-xl font-bold flex items-center gap-2 shadow-lg transition w-full md:w-auto justify-center">
                                    <Plus className="w-5 h-5" /> Ajouter un Agent
                                </button>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                                {teamMembers.map(member => (
                                    <div key={member.id} className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 hover:shadow-md transition group">
                                        <div className="flex justify-between items-start mb-4">
                                            <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${member.role === 'ADMIN' ? 'bg-purple-100 text-purple-600' : 'bg-slate-100 text-slate-600'}`}>
                                                {member.role === 'ADMIN' ? <Shield className="w-6 h-6"/> : <Users className="w-6 h-6"/>}
                                            </div>
                                            {member.pin !== '19960213' && member.id !== staffSession?.id && (
                                                <button onClick={() => deleteTeamMember(member.id)} className="p-2 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition">
                                                    <Trash2 className="w-5 h-5"/>
                                                </button>
                                            )}
                                        </div>
                                        <h4 className="text-xl font-bold text-slate-800">{member.name}</h4>
                                        <div className="flex items-center gap-2 mt-2 mb-6">
                                            <span className={`text-xs font-bold px-2 py-1 rounded ${member.role === 'ADMIN' ? 'bg-purple-100 text-purple-700' : 'bg-slate-100 text-slate-600'}`}>
                                                {member.role === 'ADMIN' ? 'ADMIN' : 'STAFF'}
                                            </span>
                                        </div>
                                        {member.pin !== '19960213' && (
                                            <div className="bg-slate-50 p-3 rounded-lg flex justify-between items-center">
                                                <span className="text-sm font-bold text-slate-500">PIN</span>
                                                <span className="font-mono font-bold text-slate-800 tracking-widest">
                                                    {member.pin.replace(/./g, '*')}
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {activeTab === 'HISTORY' && (
                        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                             <div className="p-4 border-b border-slate-100 bg-slate-50">
                                <h3 className="font-bold text-lg">Historique des Ventes</h3>
                             </div>
                              <table className="w-full text-left">
                                <thead className="bg-slate-50 text-slate-600 text-xs uppercase font-bold border-b border-slate-200">
                                    <tr><th className="p-4">Date</th><th className="p-4">Client</th><th className="p-4">Opération</th><th className="p-4">Montant</th></tr>
                                </thead>
                                <tbody>
                                    {filteredOrders.map(o => (
                                        <tr key={o.id} className="hover:bg-slate-50 border-b border-slate-50">
                                            <td className="p-4 text-sm font-mono text-slate-500">{new Date(o.date).toLocaleString()}</td>
                                            <td className="p-4 font-bold">{o.clientName}</td>
                                            <td className="p-4">
                                                <span className={`px-2 py-1 rounded text-xs font-bold ${o.paymentMethod === 'VERSEMENT' ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-600'}`}>
                                                    {o.paymentMethod === 'VERSEMENT' ? 'Versement Direct' : 'Vente'}
                                                </span>
                                            </td>
                                            <td className={`p-4 font-bold ${o.paymentMethod === 'VERSEMENT' ? 'text-green-600' : 'text-slate-800'}`}>
                                                {o.paymentMethod === 'VERSEMENT' ? '+' : ''}{formatPrice(o.paymentMethod === 'VERSEMENT' ? o.paidAmount : o.totalAmount)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                             </table>
                        </div>
                    )}

                    {/* ... SETTINGS TAB (RESTORED) ... */}
                    {activeTab === 'SETTINGS' && (
                         <div className="space-y-6">
                            {/* Security Section */}
                            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                                <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2"><Key className="w-5 h-5 text-blue-600"/> Sécurité</h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-bold text-slate-500 mb-1">Nouveau Code PIN</label>
                                        <div className="flex gap-2">
                                            <input type="text" maxLength={8} className="w-full p-3 border rounded-xl font-bold tracking-widest" placeholder="8 chiffres" value={newPin} onChange={e => setNewPin(e.target.value)} />
                                            <button onClick={handleUpdatePin} className="bg-blue-600 text-white px-4 rounded-xl font-bold hover:bg-blue-700">Modifier</button>
                                        </div>
                                    </div>
                                    <div className="p-4 bg-slate-50 rounded-xl text-sm text-slate-500">
                                        Modifie le code PIN de l'utilisateur connecté <strong>({staffSession?.name})</strong>.
                                    </div>
                                </div>
                            </div>
                            
                            {/* Data Management Section */}
                            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                                <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2"><Database className="w-5 h-5 text-purple-600"/> Données & Sauvegarde</h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div className="p-4 bg-purple-50 border border-purple-100 rounded-xl">
                                        <h4 className="font-bold text-purple-900 mb-2">Sauvegarder les Données</h4>
                                        <p className="text-sm text-purple-700 mb-4">Export complet (Produits, Clients, Ventes) en fichier JSON.</p>
                                        <button onClick={handleExportData} className="bg-purple-600 text-white px-4 py-2 rounded-lg font-bold hover:bg-purple-700 flex items-center gap-2 text-sm w-full justify-center">
                                            <Download className="w-4 h-4" /> Télécharger Sauvegarde
                                        </button>
                                    </div>
                                    <div className="p-4 bg-slate-50 border border-slate-100 rounded-xl">
                                        <h4 className="font-bold text-slate-900 mb-2">Restaurer les Données</h4>
                                        <p className="text-sm text-slate-600 mb-4">Attention : Remplace toutes les données actuelles par le fichier importé.</p>
                                        <button onClick={() => backupInputRef.current?.click()} className="bg-slate-200 text-slate-700 px-4 py-2 rounded-lg font-bold hover:bg-slate-300 flex items-center gap-2 text-sm w-full justify-center">
                                            <Upload className="w-4 h-4" /> Importer Fichier JSON
                                        </button>
                                    </div>
                                </div>
                            </div>

                            {/* Store Preferences Section */}
                             <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                                <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2"><Settings className="w-5 h-5 text-slate-600"/> Préférences Magasin</h3>
                                <div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl">
                                    <div>
                                        <h4 className="font-bold text-slate-800">Alertes Stock Faible</h4>
                                        <p className="text-sm text-slate-500">Affiche une alerte rouge quand le stock est inférieur à 5 unités.</p>
                                    </div>
                                    <button onClick={() => updateSettings({...settings, showStockAlerts: !settings.showStockAlerts})} className={`text-2xl transition ${settings.showStockAlerts ? 'text-green-600' : 'text-slate-300'}`}>
                                        {settings.showStockAlerts ? <ToggleRight className="w-8 h-8"/> : <ToggleLeft className="w-8 h-8"/>}
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                </main>
            </div>

            {/* MODALS */}
            
            {showCategoryModal && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-bold text-slate-800">Gérer les Catégories</h3>
                            <button onClick={() => setShowCategoryModal(false)}><X className="text-slate-400" /></button>
                        </div>
                        <div className="flex gap-2 mb-4">
                            <input 
                                className="flex-1 p-2 border rounded-lg font-bold" 
                                placeholder="Nouvelle catégorie..." 
                                value={newCategoryName} 
                                onChange={e => setNewCategoryName(e.target.value)}
                            />
                            <button onClick={handleAddCategory} className="bg-blue-600 text-white p-2 rounded-lg hover:bg-blue-700"><Plus className="w-5 h-5"/></button>
                        </div>
                        <div className="max-h-60 overflow-y-auto space-y-2">
                            {categories.map(c => (
                                <div key={c.id} className="flex justify-between items-center p-3 bg-slate-50 rounded-lg">
                                    <span className="font-bold text-slate-700">{c.name}</span>
                                    <button onClick={() => deleteCategory(c.id)} className="text-red-400 hover:text-red-600"><Trash2 className="w-4 h-4"/></button>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {showStockHistory && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
                        <div className="p-4 border-b bg-slate-50 flex justify-between items-center">
                            <h3 className="font-bold text-lg text-slate-800 flex items-center gap-2"><ClipboardList className="w-5 h-5"/> Historique des Mouvements de Stock</h3>
                            <button onClick={() => setShowStockHistory(false)}><X className="text-slate-400 hover:text-slate-600" /></button>
                        </div>
                        <div className="flex-1 overflow-y-auto">
                            <table className="w-full text-left">
                                <thead className="bg-slate-100 text-slate-600 text-xs uppercase font-bold sticky top-0">
                                    <tr>
                                        <th className="p-4">Date</th>
                                        <th className="p-4">Produit</th>
                                        <th className="p-4">Action</th>
                                        <th className="p-4 text-center">Qté</th>
                                        <th className="p-4 text-center">Avant</th>
                                        <th className="p-4 text-center">Après</th>
                                        <th className="p-4 text-right">Utilisateur</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {stockMovements.map(m => (
                                        <tr key={m.id} className="hover:bg-slate-50">
                                            <td className="p-4 text-xs font-mono text-slate-500">{new Date(m.date).toLocaleString()}</td>
                                            <td className="p-4 font-bold text-sm text-slate-700">{m.productName}</td>
                                            <td className="p-4">
                                                <span className={`px-2 py-1 rounded text-xs font-bold ${
                                                    m.type === 'SALE' ? 'bg-green-100 text-green-700' :
                                                    m.type === 'ADD' ? 'bg-blue-100 text-blue-700' :
                                                    m.type === 'EDIT' ? 'bg-orange-100 text-orange-700' :
                                                    m.type === 'DELETE' ? 'bg-red-100 text-red-700' :
                                                    'bg-slate-100 text-slate-600'
                                                }`}>
                                                    {m.type}
                                                </span>
                                            </td>
                                            <td className={`p-4 text-center font-bold ${m.quantityChange > 0 ? 'text-green-600' : 'text-red-600'}`}>
                                                {m.quantityChange > 0 ? '+' : ''}{m.quantityChange}
                                            </td>
                                            <td className="p-4 text-center text-slate-400 text-sm">{m.stockBefore}</td>
                                            <td className="p-4 text-center font-bold text-slate-800 text-sm">{m.stockAfter}</td>
                                            <td className="p-4 text-right text-xs text-slate-500">{m.user}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            {stockMovements.length === 0 && <div className="p-8 text-center text-slate-400 italic">Aucun mouvement enregistré.</div>}
                        </div>
                    </div>
                </div>
            )}
            
            {showManualDebtModal && (
                <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl overflow-hidden">
                         <div className="flex justify-between items-center mb-6">
                            <h3 className="text-xl font-bold text-slate-800">Versement / Dette Manuel</h3>
                            <button onClick={() => setShowManualDebtModal(false)}><X className="text-slate-400 hover:text-slate-600" /></button>
                        </div>
                        <div className="space-y-4">
                             <div>
                                <label className="block text-sm font-bold text-slate-500 mb-1">Téléphone Client *</label>
                                <input 
                                    className="w-full p-3 border rounded-xl font-bold" 
                                    value={manualDebtForm.phone} 
                                    onChange={e => setManualDebtForm({...manualDebtForm, phone: e.target.value})}
                                    onBlur={handleManualDebtBlur}
                                    placeholder="Recherche auto..."
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-slate-500 mb-1">Nom Client *</label>
                                <input 
                                    className="w-full p-3 border rounded-xl font-bold" 
                                    value={manualDebtForm.name} 
                                    onChange={e => setManualDebtForm({...manualDebtForm, name: e.target.value})}
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <button onClick={() => setManualDebtForm({...manualDebtForm, isIncrease: true})} className={`p-3 rounded-xl border-2 font-bold flex flex-col items-center gap-1 transition ${manualDebtForm.isIncrease ? 'border-red-500 bg-red-50 text-red-600' : 'border-slate-100 text-slate-400'}`}>
                                    <Plus className="w-5 h-5"/> Ajouter Dette
                                </button>
                                <button onClick={() => setManualDebtForm({...manualDebtForm, isIncrease: false})} className={`p-3 rounded-xl border-2 font-bold flex flex-col items-center gap-1 transition ${!manualDebtForm.isIncrease ? 'border-green-500 bg-green-50 text-green-600' : 'border-slate-100 text-slate-400'}`}>
                                    <Banknote className="w-5 h-5"/> Encaisser / Réduire
                                </button>
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-slate-500 mb-1">Montant (DA) *</label>
                                <input type="number" className="w-full p-3 border rounded-xl font-bold text-lg" value={manualDebtForm.amount} onChange={e => setManualDebtForm({...manualDebtForm, amount: parseFloat(e.target.value) || 0})} />
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-slate-500 mb-1">Motif / Description *</label>
                                <textarea className="w-full p-3 border rounded-xl text-sm" rows={2} placeholder="Ex: Facture oubliée..." value={manualDebtForm.description} onChange={e => setManualDebtForm({...manualDebtForm, description: e.target.value})} />
                            </div>
                        </div>
                        <div className="flex gap-3 mt-6">
                            <button onClick={() => setShowManualDebtModal(false)} className="flex-1 py-3 text-slate-500 font-bold hover:bg-slate-50 rounded-xl">Annuler</button>
                            <button onClick={handleSaveManualDebt} className="flex-1 py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 shadow-lg">Enregistrer</button>
                        </div>
                    </div>
                </div>
            )}
            
            {showUserModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
                     <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl">
                        {/* ... User Modal Content ... */}
                        <h3 className="text-xl font-bold text-slate-800 mb-4">Ajouter un nouveau membre</h3>
                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-bold text-slate-500 mb-1">Nom Complet</label>
                                <input className="w-full p-3 border rounded-xl font-bold" placeholder="Ex: Jean Dupont" value={newUser.name} onChange={e => setNewUser({...newUser, name: e.target.value})} />
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-slate-500 mb-1">Code PIN (8 chiffres)</label>
                                <input className="w-full p-3 border rounded-xl font-bold tracking-widest" placeholder="00000000" maxLength={8} value={newUser.pin} onChange={e => setNewUser({...newUser, pin: e.target.value})} />
                            </div>
                             <div>
                                <label className="block text-sm font-bold text-slate-500 mb-1">Rôle / Accès</label>
                                <div className="grid grid-cols-2 gap-3">
                                    <button onClick={() => setNewUser({...newUser, role: 'STAFF'})} className={`p-3 rounded-xl border-2 font-bold transition ${newUser.role === 'STAFF' ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-100 text-slate-400'}`}>Vendeur</button>
                                    <button onClick={() => setNewUser({...newUser, role: 'ADMIN'})} className={`p-3 rounded-xl border-2 font-bold transition ${newUser.role === 'ADMIN' ? 'border-purple-600 bg-purple-50 text-purple-700' : 'border-slate-100 text-slate-400'}`}>Admin</button>
                                </div>
                            </div>
                        </div>
                        <div className="flex gap-3 mt-6">
                            <button onClick={() => setShowUserModal(false)} className="flex-1 py-3 text-slate-500 font-bold hover:bg-slate-50 rounded-xl">Annuler</button>
                            <button onClick={handleAddUser} className="flex-1 py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 shadow-lg">Créer Compte</button>
                        </div>
                    </div>
                </div>
            )}
            
            {showSettleModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl">
                        <h3 className="text-xl font-bold text-slate-800 mb-2">Encaisser Dette</h3>
                        <p className="text-slate-500 mb-4">Client: <span className="font-bold text-slate-800">{selectedDebtor?.storeName}</span></p>
                        
                        <div className="mb-4">
                            <label className="block text-sm font-bold text-slate-500 mb-1">Montant à régler (DA)</label>
                            <input type="number" className="w-full p-3 border rounded-xl font-bold text-lg" value={settleAmount} onChange={e => setSettleAmount(parseFloat(e.target.value) || 0)} autoFocus />
                        </div>
                        
                        <div className="flex gap-3">
                            <button onClick={() => setShowSettleModal(false)} className="flex-1 py-3 text-slate-500 font-bold hover:bg-slate-50 rounded-xl">Annuler</button>
                            <button onClick={handleSettleDebt} className="flex-1 py-3 bg-green-600 text-white font-bold rounded-xl hover:bg-green-700 shadow-lg">Confirmer</button>
                        </div>
                    </div>
                </div>
            )}
            
            {showProductModal && (
                <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
                        <div className="p-4 border-b flex justify-between items-center bg-orange-50">
                            <h3 className="font-bold text-lg text-orange-900 flex items-center gap-2">
                                <Package className="w-5 h-5"/> {editingProduct ? 'Modifier Produit' : 'Nouveau Produit'}
                            </h3>
                            <button onClick={() => setShowProductModal(false)}><X className="text-orange-400 hover:text-orange-600" /></button>
                        </div>
                        <div className="p-6 overflow-y-auto space-y-4">
                            <div className="flex justify-center mb-4">
                                <div className="relative group cursor-pointer" onClick={() => imageInputRef.current?.click()}>
                                    <div className="w-32 h-32 rounded-xl bg-slate-100 border-2 border-dashed border-slate-300 flex items-center justify-center overflow-hidden">
                                        {productForm.image ? (
                                            <img src={productForm.image} className="w-full h-full object-cover" onError={addImageFallback}/>
                                        ) : (
                                            <ImageIcon className="w-10 h-10 text-slate-300" />
                                        )}
                                    </div>
                                    <input type="file" ref={imageInputRef} className="hidden" accept="image/*" onChange={handleImageUpload} />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="col-span-2">
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Désignation *</label>
                                    <input className="w-full p-2 border rounded-lg font-bold" value={productForm.name || ''} onChange={e => setProductForm({...productForm, name: e.target.value})} placeholder="Nom du produit" />
                                </div>
                            </div>
                             <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Marque</label>
                                    <input className="w-full p-2 border rounded-lg" value={productForm.brand || ''} onChange={e => setProductForm({...productForm, brand: e.target.value})} placeholder="Ex: Energical" />
                                </div>
                                 <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Catégorie</label>
                                    <select className="w-full p-2 border rounded-lg" value={productForm.category || ''} onChange={e => setProductForm({...productForm, category: e.target.value})}>
                                        {categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                                        <option value="Import">Import</option>
                                    </select>
                                </div>
                            </div>
                            <div className="grid grid-cols-3 gap-4">
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Ref. Interne *</label>
                                    <input className="w-full p-2 border rounded-lg font-mono" value={productForm.internalCode || ''} onChange={e => setProductForm({...productForm, internalCode: e.target.value})} placeholder="CODE-001" />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Code Barre</label>
                                    <input className="w-full p-2 border rounded-lg font-mono" value={productForm.barcode || ''} onChange={e => setProductForm({...productForm, barcode: e.target.value})} placeholder="3000..." />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Stock Actuel</label>
                                    <input type="number" className="w-full p-2 border rounded-lg font-bold" value={productForm.stock} onChange={e => setProductForm({...productForm, stock: parseInt(e.target.value) || 0})} />
                                </div>
                            </div>
                             <div className="border-t border-slate-100 pt-4">
                                 <label className="block text-xs font-bold text-slate-500 uppercase mb-3">Tarification (DA)</label>
                                 <div className="grid grid-cols-3 gap-4">
                                     <div>
                                         <span className="text-xs text-slate-400 block mb-1">Détail (Public)</span>
                                         <input type="number" step="0.01" className="w-full p-2 border rounded-lg font-bold text-slate-700" value={productForm.prices?.[PricingTier.RETAIL] || 0} onChange={e => setProductForm({...productForm, prices: {...productForm.prices!, [PricingTier.RETAIL]: parseFloat(e.target.value)||0}})} />
                                     </div>
                                     <div>
                                         <span className="text-xs text-slate-400 block mb-1">Semi-Gros (Pro)</span>
                                         <input type="number" step="0.01" className="w-full p-2 border rounded-lg font-bold text-blue-600" value={productForm.prices?.[PricingTier.WHOLESALE] || 0} onChange={e => setProductForm({...productForm, prices: {...productForm.prices!, [PricingTier.WHOLESALE]: parseFloat(e.target.value)||0}})} />
                                     </div>
                                     <div>
                                         <span className="text-xs text-slate-400 block mb-1">Gros (VIP)</span>
                                         <input type="number" step="0.01" className="w-full p-2 border rounded-lg font-bold text-purple-600" value={productForm.prices?.[PricingTier.VIP] || 0} onChange={e => setProductForm({...productForm, prices: {...productForm.prices!, [PricingTier.VIP]: parseFloat(e.target.value)||0}})} />
                                     </div>
                                 </div>
                            </div>
                        </div>
                        <div className="p-4 bg-slate-50 border-t flex justify-end gap-3">
                            <button onClick={() => setShowProductModal(false)} className="px-6 py-3 rounded-xl font-bold text-slate-500 hover:bg-slate-200">Annuler</button>
                            <button onClick={saveProduct} className="px-6 py-3 rounded-xl font-bold bg-orange-600 text-white hover:bg-orange-700 shadow-lg flex items-center gap-2"><Save className="w-5 h-5"/> Enregistrer</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AdminDashboard;

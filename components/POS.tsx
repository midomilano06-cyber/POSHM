
import React, { useState, useMemo, useEffect, useRef } from 'react';
import * as RouterDOM from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { PricingTier, Product, Client, PaymentMethod, HeldCart } from '../types';
import { 
  Search, ShoppingCart, User, X, Trash2, CreditCard, 
  Banknote, RefreshCw, CheckCircle, Printer, ArrowLeft, 
  LayoutGrid, List, Plus, Minus, ScanBarcode, History,
  Lock, PauseCircle, PlayCircle, Coins, Clock, Receipt, Keyboard,
  Package, Upload, Edit, Save, ArrowDownToLine, ArrowUpFromLine, LogOut, FileDown, FileUp,
  Image as ImageIcon, AlertCircle, UserPlus, Wallet
} from 'lucide-react';
import { formatPrice, addImageFallback, fileToBase64, getTierLabel, getTierStyle } from '../utils/helpers';
// Import CSV/Excel libraries
import Papa from 'papaparse';
import * as XLSX from 'xlsx';

export const POS: React.FC = () => {
  const { 
      products, clients, categories, addOrder, addClient, staffSession, teamMembers,
      posSession, openPOSSession, closePOSSession, orders,
      heldCarts, holdCart, resumeCart, deleteHeldCart,
      addProduct, updateProduct, deleteProduct, importBatchProducts, logout, settings,
      processDirectPayment
  } = useStore();
  const navigate = RouterDOM.useNavigate();
  
  // --- STATE POS ---
  const [viewMode, setViewMode] = useState<'SALES' | 'STOCK'>('SALES');
  const [selectedCategory, setSelectedCategory] = useState<string>('Tout');
  const [searchTerm, setSearchTerm] = useState('');
  const [cart, setCart] = useState<{product: Product, qty: number}[]>([]);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  
  // Time State
  const [currentTime, setCurrentTime] = useState(new Date());

  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showDirectPaymentModal, setShowDirectPaymentModal] = useState(false);
  const [showClientModal, setShowClientModal] = useState(false);
  const [showOpenSessionModal, setShowOpenSessionModal] = useState(false);
  const [showCloseSessionModal, setShowCloseSessionModal] = useState(false);
  const [showHeldCartsModal, setShowHeldCartsModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showProductModal, setShowProductModal] = useState(false);

  // Payment Logic
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [tenderedAmount, setTenderedAmount] = useState<number>(0);
  const [printReceipt, setPrintReceipt] = useState(true);
  
  // New Client Logic (Rule 7)
  const [newClientName, setNewClientName] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');
  const [newClientTier, setNewClientTier] = useState<PricingTier>(PricingTier.RETAIL);

  // Direct Payment State
  const [directPaymentForm, setDirectPaymentForm] = useState({
      name: '',
      phone: '',
      tier: PricingTier.RETAIL,
      amount: 0
  });
  
  // Enhance lastOrder state to include items for the receipt
  const [lastOrder, setLastOrder] = useState<{ id: string, paid: number, change: number, debt: number, items?: {product: Product, qty: number}[] } | null>(null);
  
  const [openingFund, setOpeningFund] = useState('');
  const [closingFund, setClosingFund] = useState('');

  // Stock Management State
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productForm, setProductForm] = useState<Partial<Product>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const tenderedInputRef = useRef<HTMLInputElement>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);

  // Computed Permission
  const isAdmin = staffSession?.role === 'ADMIN';

  // Clock Timer
  useEffect(() => {
      const timer = setInterval(() => setCurrentTime(new Date()), 1000);
      return () => clearInterval(timer);
  }, []);

  // Initial Check for Session
  useEffect(() => {
      if (staffSession && !posSession) {
          setShowOpenSessionModal(true);
      }
  }, [staffSession, posSession]);

  // Focus tendered input when payment modal opens
  useEffect(() => {
      if (showPaymentModal && tenderedInputRef.current) {
          tenderedInputRef.current.focus();
      }
  }, [showPaymentModal]);

  // Keyboard Shortcuts Listener
  useEffect(() => {
      const handleShortcuts = (e: KeyboardEvent) => {
          // F2: Search Focus
          if (e.key === 'F2') {
              e.preventDefault();
              searchInputRef.current?.focus();
          }
          // F4: Client Modal (Only in Sales)
          if (e.key === 'F4' && viewMode === 'SALES') {
              e.preventDefault();
              setShowClientModal(true);
          }
          // F9 or Insert: Pay (Only in Sales)
          if ((e.key === 'F9' || e.key === 'Insert') && viewMode === 'SALES') {
              e.preventDefault();
              if (cart.length > 0 && !showPaymentModal) handleCheckout();
          }
          // Escape: Cancel Modal or Cart
          if (e.key === 'Escape') {
              e.preventDefault();
              if (showPaymentModal) setShowPaymentModal(false);
              else if (showClientModal) setShowClientModal(false);
              else if (showHistoryModal) setShowHistoryModal(false);
              else if (showHeldCartsModal) setShowHeldCartsModal(false);
              else if (showProductModal) setShowProductModal(false);
              else if (showDirectPaymentModal) setShowDirectPaymentModal(false);
          }
      };

      window.addEventListener('keydown', handleShortcuts);
      return () => window.removeEventListener('keydown', handleShortcuts);
  }, [cart, showPaymentModal, showClientModal, viewMode, showDirectPaymentModal]);

  // Barcode Listener
  useEffect(() => {
      let buffer = '';
      let lastKeyTime = Date.now();

      const handleGlobalKeyDown = (e: KeyboardEvent) => {
          if ((e.target as HTMLElement).tagName === 'INPUT') return;

          const currentTime = Date.now();
          if (currentTime - lastKeyTime > 100) buffer = '';
          lastKeyTime = currentTime;

          if (e.key === 'Enter') {
              if (buffer.length > 2) handleScan(buffer);
              buffer = '';
          } else if (e.key.length === 1) {
              buffer += e.key;
          }
      };

      window.addEventListener('keydown', handleGlobalKeyDown);
      return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [products, viewMode]);

  const handleScan = (code: string) => {
      if (viewMode === 'SALES') {
          const product = products.find(p => p.barcode === code || p.internalCode === code);
          if (product) addToCart(product);
          else alert("Produit inconnu: " + code);
      } else {
          // In Stock Mode, filter the list
          setSearchTerm(code);
      }
  };

  // --- COMPUTED ---
  const filteredProducts = useMemo(() => {
      return products.filter(p => {
          const matchesCat = selectedCategory === 'Tout' || p.category === selectedCategory;
          const matchesSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                                p.internalCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                                p.barcode?.includes(searchTerm);
          return matchesCat && matchesSearch;
      });
  }, [products, selectedCategory, searchTerm]);

  // Rule 6: Client Type Logic
  const currentTier = selectedClient?.tier || (showPaymentModal && newClientTier) || PricingTier.RETAIL;

  const cartTotal = useMemo(() => {
      return cart.reduce((sum, item) => sum + (item.product.prices[currentTier] * item.qty), 0);
  }, [cart, currentTier]);

  const changeAmount = useMemo(() => {
      return Math.max(0, tenderedAmount - cartTotal);
  }, [tenderedAmount, cartTotal]);

  const debtAmount = useMemo(() => {
      return Math.max(0, cartTotal - tenderedAmount);
  }, [tenderedAmount, cartTotal]);

  // Rule 7: Strict Validation
  // If Debt > 0 (Credit/Partial), we MUST have a valid client.
  // - Either an existing selectedClient (system already has phone)
  // - OR a New Client with Name AND Phone filled in
  const isDebtTransaction = debtAmount > 0;
  
  const canValidatePayment = useMemo(() => {
      if (!isDebtTransaction) return true; // Cash full payment always ok
      
      if (selectedClient) {
          // Existing client, system has phone in DB (we assume valid data)
          return true;
      } else {
          // New Client (Quick Create)
          // Must have Name AND Phone to allow Debt
          return newClientName.trim().length > 0 && newClientPhone.trim().length > 0;
      }
  }, [isDebtTransaction, selectedClient, newClientName, newClientPhone]);

  // --- ACTIONS ---
  const addToCart = (product: Product) => {
      setCart(prev => {
          const exists = prev.find(i => i.product.id === product.id);
          if (exists) {
              return prev.map(i => i.product.id === product.id ? { ...i, qty: i.qty + 1 } : i);
          }
          return [...prev, { product, qty: 1 }];
      });
  };

  // Rule 5.3 & 5.4: Direct Input and No Limit
  const setItemQty = (pid: string, newQty: number) => {
      if (newQty < 1) return;
      setCart(prev => prev.map(i => i.product.id === pid ? { ...i, qty: newQty } : i));
  };

  const updateQty = (pid: string, delta: number) => {
      setCart(prev => prev.map(i => {
          if (i.product.id === pid) {
              const newQty = Math.max(1, i.qty + delta);
              return { ...i, qty: newQty };
          }
          return i;
      }));
  };

  const removeFromCart = (pid: string) => {
      setCart(prev => prev.filter(i => i.product.id !== pid));
  };

  const handleCheckout = () => {
      if (cart.length === 0) return alert("Panier vide");
      // Default state
      setTenderedAmount(cartTotal);
      setPaymentMethod('CASH');
      setPrintReceipt(false); // Optional by default
      // Reset New Client Form
      setNewClientName('');
      setNewClientPhone('');
      setNewClientTier(PricingTier.RETAIL);
      
      setShowPaymentModal(true);
  };

  const selectPaymentOption = (type: 'CASH' | 'CREDIT' | 'VERSEMENT') => {
      if (type === 'CASH') {
          setPaymentMethod('CASH');
          setTenderedAmount(cartTotal);
      } else if (type === 'CREDIT') {
          setPaymentMethod('CREDIT');
          setTenderedAmount(0);
      } else if (type === 'VERSEMENT') {
          setPaymentMethod('VERSEMENT');
          setTenderedAmount(0); 
          setTimeout(() => tenderedInputRef.current?.focus(), 50);
      }
  };

  const confirmPayment = () => {
      if (!canValidatePayment) {
          alert("Pour un Crédit ou Versement, il faut obligatoirement un Client (Nom + Téléphone).");
          return;
      }
      
      let finalClientId = selectedClient ? selectedClient.id : 'WALK_IN';
      let finalClientName = selectedClient ? selectedClient.storeName : 'Client de Passage';

      // Rule 7.3 & 7.4: Auto Create Client if needed
      if (!selectedClient && isDebtTransaction) {
           // Check if client exists by phone before creating duplicates
           const existing = clients.find(c => c.phone.replace(/\s/g,'') === newClientPhone.replace(/\s/g,''));
           
           if (existing) {
               finalClientId = existing.id;
               finalClientName = existing.storeName;
           } else {
               const newClient: Client = {
                   id: `c_${Date.now()}`,
                   storeName: newClientName,
                   phone: newClientPhone,
                   tier: newClientTier,
                   totalDebt: 0
               };
               addClient(newClient);
               finalClientId = newClient.id;
               finalClientName = newClient.storeName;
           }
      } else if (!selectedClient && !isDebtTransaction) {
          // Cash payment, no client selected -> Walk In
          finalClientId = 'WALK_IN';
          finalClientName = 'Client de Passage';
      }

      const orderItems = cart.map(i => ({
          productId: i.product.id,
          productName: i.product.name,
          quantity: i.qty,
          priceAtMoment: i.product.prices[currentTier], // Use the tier determined at validation
          total: i.product.prices[currentTier] * i.qty
      }));

      const orderId = `pos_${Date.now()}`;
      const paid = tenderedAmount > cartTotal ? cartTotal : tenderedAmount;
      const debt = Math.max(0, cartTotal - tenderedAmount);
      
      addOrder({
          id: orderId,
          clientId: finalClientId,
          clientName: finalClientName,
          items: orderItems,
          totalAmount: cartTotal,
          paidAmount: paid,
          debt: debt,
          date: new Date().toISOString(),
          status: debt > 0 ? 'PARTIAL' : 'PAID',
          paymentMethod: paymentMethod
      });

      // Prepare for receipt
      setLastOrder({
          id: orderId,
          paid: tenderedAmount, 
          change: changeAmount, 
          debt: debt, 
          items: [...cart] 
      });

      // Optional print
      if (printReceipt) {
           setTimeout(() => window.print(), 100);
      }
      
      setCart([]);
      setShowPaymentModal(false);
      setSelectedClient(null);
  };

  // --- DIRECT PAYMENT ACTION ---
  const handleOpenDirectPayment = () => {
      setDirectPaymentForm({ name: '', phone: '', tier: PricingTier.RETAIL, amount: 0 });
      setShowDirectPaymentModal(true);
  };

  const confirmDirectPayment = () => {
      const { name, phone, tier, amount } = directPaymentForm;
      if (!name || !phone || amount <= 0) {
          alert("Nom, Téléphone et Montant > 0 obligatoires.");
          return;
      }
      processDirectPayment(name, phone, tier, amount);
      setShowDirectPaymentModal(false);
      alert("Versement enregistré avec succès.");
  };

  const handleDirectPaymentPhoneBlur = () => {
      // Auto-fill if phone exists
      const found = clients.find(c => c.phone.replace(/\s/g,'') === directPaymentForm.phone.replace(/\s/g,''));
      if (found) {
          setDirectPaymentForm(prev => ({
              ...prev, 
              name: found.storeName,
              tier: found.tier
          }));
      }
  };

  // --- STOCK ACTIONS ---
  const handleEditProduct = (p: Product) => {
      setEditingProduct(p);
      setProductForm({ ...p });
      setShowProductModal(true);
  };

  const handleDeleteProduct = (id: string) => {
      if (window.confirm("Êtes-vous sûr de vouloir supprimer ce produit définitivement ?")) {
          deleteProduct(id);
      }
  };

  const handleCreateProduct = () => {
      setEditingProduct(null);
      setProductForm({
          category: 'Electricité',
          brand: 'Energical',
          stock: 0,
          prices: { [PricingTier.RETAIL]: 0, [PricingTier.WHOLESALE]: 0, [PricingTier.VIP]: 0 },
          image: 'https://picsum.photos/200'
      });
      setShowProductModal(true);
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

  const saveProduct = () => {
      if (!productForm.name || !productForm.internalCode) return alert("Nom et Référence requis");
      
      const newProduct: Product = {
          id: editingProduct ? editingProduct.id : `p_${Date.now()}`,
          name: productForm.name!,
          internalCode: productForm.internalCode!,
          barcode: productForm.barcode || '',
          brand: productForm.brand || '',
          category: productForm.category || 'Electricité',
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

  // --- IMPORT / EXPORT LOGIC ---
  const handleExport = () => {
    const exportData = products.map(p => ({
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
    XLSX.writeFile(wb, "proelec_stock_export.xlsx");
};

const handleImportClick = () => {
    fileInputRef.current?.click();
};

const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();

    reader.onload = (evt) => {
        const data = evt.target?.result;
        if (!data) return;

        let parsedData: any[] = [];

        if (file.name.endsWith('.csv')) {
            Papa.parse(data as string, {
                header: true,
                skipEmptyLines: true,
                complete: (results) => {
                    processImportedData(results.data);
                }
            });
        } else {
            const workbook = XLSX.read(data, { type: 'binary' });
            const sheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[sheetName];
            parsedData = XLSX.utils.sheet_to_json(worksheet);
            processImportedData(parsedData);
        }
    };

    if (file.name.endsWith('.csv')) {
        reader.readAsText(file);
    } else {
        reader.readAsBinaryString(file);
    }
    e.target.value = '';
};

const processImportedData = (data: any[]) => {
    const newProducts: Product[] = [];
    let successCount = 0;
    let failCount = 0;

    data.forEach((row: any) => {
        const name = row['Nom'] || row['Name'];
        let internalCode = row['Référence'] || row['InternalCode'];
        
        if (!name) {
            failCount++;
            return;
        }

        if (!internalCode || internalCode === 'N/A' || internalCode === '') {
            internalCode = `GEN-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substr(2,3).toUpperCase()}`;
        }

        let stockVal = 0;
        const rawStock = row['Stock'] || row['stock'];
        if (typeof rawStock === 'number') {
            stockVal = rawStock;
        } else if (typeof rawStock === 'string') {
            const lower = rawStock.toLowerCase();
            if (lower.includes('rupture')) stockVal = 0;
            else if (lower.includes('stock')) stockVal = 100;
            else stockVal = parseInt(rawStock) || 0;
        }

        const product: Product = {
            id: row.ID || `p_${Date.now()}_${Math.random().toString(36).substr(2,5)}`,
            internalCode: internalCode,
            name: name,
            barcode: row['Barcode'] || row['CodeBarre'] || '',
            brand: row['Marque'] || row['Brand'] || 'Energical',
            category: row['Catégorie'] || row['Category'] || 'Import',
            description: row['Description'] || '',
            stock: stockVal,
            image: row['Image URL'] || row['Image'] || 'https://picsum.photos/200',
            prices: {
                [PricingTier.RETAIL]: Number(row['Prix Détail'] || row['Price_Retail']) || 0,
                [PricingTier.WHOLESALE]: Number(row['Prix Semi-Gros'] || row['Price_Wholesale']) || 0,
                [PricingTier.VIP]: Number(row['Prix Gros'] || row['Price_VIP']) || 0
            }
        };
        newProducts.push(product);
        successCount++;
    });

    if (newProducts.length > 0) {
        importBatchProducts(newProducts);
        alert(`${successCount} produits importés/mis à jour avec succès. ${failCount} ignorés.`);
    } else {
        alert("Aucun produit valide trouvé dans le fichier.");
    }
};

  // --- SESSION & HOLD MANAGEMENT ---
  const handleOpenSession = async () => {
      const fund = parseFloat(openingFund);
      if (isNaN(fund)) return alert("Montant invalide");
      await openPOSSession(fund);
      setShowOpenSessionModal(false);
  };

  const handleCloseSession = async () => {
      const fund = parseFloat(closingFund);
      if (isNaN(fund)) return alert("Montant invalide");
      
      if(window.confirm("Êtes-vous sûr de vouloir clôturer la caisse ?")) {
          await closePOSSession(fund);
          setShowCloseSessionModal(false);
          navigate(staffSession?.role === 'ADMIN' ? '/admin/dashboard' : '/field-ops-app-v2');
      }
  };

  const handleHoldCart = () => {
      if(cart.length === 0) return;
      const note = prompt("Note pour ce panier (optionnel) :");
      holdCart({
          id: `held_${Date.now()}`,
          client: selectedClient,
          items: cart,
          savedAt: new Date().toISOString(),
          note: note || undefined
      });
      setCart([]);
      setSelectedClient(null);
  };

  const handleResumeCart = (held: HeldCart) => {
      setCart(held.items);
      setSelectedClient(held.client);
      resumeCart(held.id);
      setShowHeldCartsModal(false);
  };

  const handleExit = () => {
      if(cart.length > 0) {
          if(window.confirm("Panier en cours ! Voulez-vous le mettre en attente avant de sortir ?")) {
              handleHoldCart();
          } else {
              return; // User cancelled exit
          }
      }
      if (staffSession?.role === 'ADMIN') navigate('/admin/dashboard');
      else navigate('/field-ops-app-v2');
  };

  // --- MODALS ---

  if (showOpenSessionModal) return (
      <div className="fixed inset-0 bg-slate-900 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-8 w-full max-w-md text-center shadow-2xl">
              <div className="w-20 h-20 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-6">
                  <Lock className="w-10 h-10 text-blue-600" />
              </div>
              <h2 className="text-2xl font-bold text-slate-800 mb-2">Ouverture de Caisse</h2>
              <p className="text-slate-500 mb-6">Veuillez compter et saisir le fond de caisse initial.</p>
              
              <div className="mb-6">
                  <label className="block text-left font-bold text-slate-700 mb-2">Fond de Caisse (Espèces)</label>
                  <div className="relative">
                      <Coins className="absolute left-4 top-3.5 text-slate-400 w-5 h-5" />
                      <input 
                          type="number" 
                          className="w-full pl-12 p-3 border rounded-xl text-xl font-bold"
                          placeholder="0.00"
                          value={openingFund}
                          onChange={e => setOpeningFund(e.target.value)}
                          autoFocus
                      />
                  </div>
              </div>
              
              <button onClick={handleOpenSession} className="w-full bg-blue-600 text-white py-4 rounded-xl font-bold hover:bg-blue-700 transition shadow-lg">
                  Ouvrir la Session
              </button>
              <button onClick={() => { logout(); navigate('/login'); }} className="w-full mt-4 text-slate-400 hover:text-white flex items-center justify-center gap-2"><LogOut className="w-4 h-4"/> Annuler et Déconnexion</button>
          </div>
      </div>
  );

  return (
    <div className="h-screen w-screen bg-slate-100 flex flex-col lg:flex-row overflow-hidden font-roboto">
      <input type="file" ref={fileInputRef} className="hidden" accept=".csv, .xlsx, .xls" onChange={handleFileChange} />

      {/* LEFT: CATALOGUE or STOCK LIST */}
      <div className="flex-1 flex flex-col h-full relative overflow-hidden order-2 lg:order-1">
          {/* Top Bar */}
          <div className="bg-white p-3 flex flex-col lg:flex-row items-start lg:items-center justify-between shadow-sm z-10 border-b border-slate-200 gap-3">
              <div className="flex flex-col lg:flex-row items-start lg:items-center gap-4 w-full lg:w-auto">
                  {/* MODE SWITCH */}
                  <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200 w-full lg:w-auto">
                      <button 
                          onClick={() => setViewMode('SALES')} 
                          className={`flex-1 lg:flex-none flex justify-center items-center gap-2 px-4 py-2 rounded-lg font-bold text-sm transition ${viewMode === 'SALES' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                      >
                          <ArrowUpFromLine className="w-4 h-4"/> Vente
                      </button>
                      <button 
                          onClick={() => setViewMode('STOCK')} 
                          className={`flex-1 lg:flex-none flex justify-center items-center gap-2 px-4 py-2 rounded-lg font-bold text-sm transition ${viewMode === 'STOCK' ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                      >
                          <ArrowDownToLine className="w-4 h-4"/> Stock
                      </button>
                  </div>

                  <div className="hidden lg:block h-8 w-px bg-slate-200"></div>

                  <div className="flex justify-between w-full lg:w-auto gap-4">
                      {/* REAL TIME CLOCK */}
                      <div className="flex items-center gap-2 text-slate-700 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-100">
                          <Clock className="w-4 h-4 text-blue-500" />
                          <span className="font-mono font-bold text-sm">
                              {currentTime.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit', second:'2-digit'})}
                          </span>
                      </div>

                      {/* NEW: DIRECT PAYMENT BUTTON */}
                      <button onClick={handleOpenDirectPayment} className="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-2 shadow-sm whitespace-nowrap">
                          <Wallet className="w-4 h-4" /> Versement Direct
                      </button>
                  </div>
              </div>
              
              <div className="flex flex-col lg:flex-row items-center gap-2 w-full lg:w-auto">
                 {/* PILL CATEGORY LIST */}
                 <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2 px-1 w-full lg:w-auto">
                    <button onClick={() => setSelectedCategory('Tout')} 
                        className={`px-5 py-2 rounded-full font-bold whitespace-nowrap transition shadow-sm border text-sm ${selectedCategory === 'Tout' ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'}`}>
                        Tout
                    </button>
                    {categories.map(c => (
                         <button key={c.id} onClick={() => setSelectedCategory(c.name)} 
                            className={`px-5 py-2 rounded-full font-bold whitespace-nowrap transition shadow-sm border text-sm ${selectedCategory === c.name ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'}`}>
                            {c.name}
                         </button>
                    ))}
                  </div>

                 <div className="relative w-full lg:w-64 flex gap-2">
                    <div className="relative flex-1">
                        <Search className="absolute left-3 top-2.5 text-slate-400 w-5 h-5" />
                        <input 
                            ref={searchInputRef}
                            className="w-full pl-10 pr-4 py-2 bg-slate-100 border-none rounded-lg focus:ring-2 focus:ring-blue-500 font-bold text-slate-700" 
                            placeholder="Scan ou Recherche (F2)..." 
                            value={searchTerm} 
                            onChange={e => setSearchTerm(e.target.value)} 
                            autoFocus 
                        />
                    </div>
                     <button onClick={() => { logout(); navigate('/login'); }} className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition" title="Verrouiller / Déconnexion">
                         <Lock className="w-5 h-5" />
                     </button>
                 </div>
              </div>
          </div>

          {/* MAIN CONTENT AREA */}
          <div className="flex-1 overflow-y-auto p-4 bg-slate-100">
              {viewMode === 'SALES' ? (
                  /* SALES VIEW (GRID) */
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
                      {filteredProducts.map(p => (
                          <div key={p.id} onClick={() => addToCart(p)} className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden cursor-pointer hover:shadow-md transition active:scale-95 flex flex-col group h-full">
                              <div className="h-32 p-2 bg-white flex items-center justify-center relative">
                                  <img src={p.image} className="max-h-full max-w-full object-contain group-hover:scale-105 transition duration-300" onError={addImageFallback} />
                                  <div className={`absolute top-2 right-2 text-white text-[10px] font-bold px-1.5 py-0.5 rounded shadow-sm ${settings.showStockAlerts && p.stock <= 5 ? 'bg-red-600 animate-pulse' : 'bg-slate-900'}`}>
                                      {p.stock}
                                  </div>
                              </div>
                              <div className="p-3 flex-1 flex flex-col border-t border-slate-50 bg-slate-50/50">
                                  <h3 className="font-bold text-sm text-slate-800 leading-tight line-clamp-2 mb-1">{p.name}</h3>
                                  <div className="mt-auto flex justify-end">
                                      <span className="font-black text-blue-600">{formatPrice(p.prices[currentTier])}</span>
                                  </div>
                              </div>
                          </div>
                      ))}
                  </div>
              ) : (
                  /* STOCK VIEW (TABLE) */
                  <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden overflow-x-auto">
                      <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row justify-between items-start md:items-center bg-slate-50 gap-4">
                           <h3 className="font-bold text-lg text-slate-800 flex items-center gap-2">
                               <Package className="w-5 h-5 text-orange-600"/> Gestion du Stock
                           </h3>
                           <div className="flex flex-wrap gap-2">
                               <button onClick={handleImportClick} className="bg-white text-slate-600 border border-slate-300 hover:bg-slate-50 px-3 py-2 rounded-lg font-bold flex items-center gap-2 transition text-sm">
                                   <FileUp className="w-4 h-4" /> Import CSV
                               </button>
                               <button onClick={handleExport} className="bg-white text-slate-600 border border-slate-300 hover:bg-slate-50 px-3 py-2 rounded-lg font-bold flex items-center gap-2 transition text-sm">
                                   <FileDown className="w-4 h-4" /> Export
                               </button>
                               <button onClick={handleCreateProduct} className="bg-orange-600 hover:bg-orange-700 text-white px-4 py-2 rounded-lg font-bold flex items-center gap-2 shadow-lg transition">
                                   <Plus className="w-5 h-5" /> Nouveau
                               </button>
                           </div>
                      </div>
                      <table className="w-full text-left min-w-[700px]">
                          <thead className="bg-slate-100 text-slate-600 text-xs uppercase font-bold sticky top-0">
                              <tr>
                                  <th className="p-4">Ref / Désignation</th>
                                  <th className="p-4">Catégorie</th>
                                  <th className="p-4 text-center">Stock</th>
                                  <th className="p-4 text-right">Prix</th>
                                  <th className="p-4 text-center">Actions</th>
                              </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                              {filteredProducts.map(p => (
                                  <tr key={p.id} className="hover:bg-slate-50 group">
                                      <td className="p-4">
                                          <div className="font-bold text-slate-800">{p.name}</div>
                                          <div className="font-mono text-xs font-bold text-slate-500">{p.internalCode} {p.brand ? `- ${p.brand}` : ''}</div>
                                      </td>
                                      <td className="p-4 text-sm text-slate-600">
                                          <span className="px-2 py-1 bg-slate-100 rounded text-xs font-bold">{p.category}</span>
                                      </td>
                                      <td className="p-4 text-center">
                                          <span className={`font-bold px-2 py-1 rounded ${settings.showStockAlerts && p.stock <= 5 ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'}`}>{p.stock}</span>
                                      </td>
                                      <td className="p-4 text-right font-bold text-slate-700">{formatPrice(p.prices[PricingTier.RETAIL])}</td>
                                      <td className="p-4 text-center">
                                          <div className="flex items-center justify-center gap-2">
                                            <button onClick={() => handleEditProduct(p)} className="p-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition">
                                                <Edit className="w-4 h-4"/>
                                            </button>
                                            <button onClick={() => handleDeleteProduct(p.id)} className="p-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition">
                                                <Trash2 className="w-4 h-4"/>
                                            </button>
                                          </div>
                                      </td>
                                  </tr>
                              ))}
                          </tbody>
                      </table>
                  </div>
              )}
          </div>
      </div>

      {/* RIGHT: CART & CHECKOUT (Only visible in SALES Mode) */}
      {viewMode === 'SALES' && (
      <div className="w-full lg:w-[420px] bg-white flex flex-col h-1/3 lg:h-full border-t lg:border-t-0 lg:border-l shadow-2xl z-20 order-1 lg:order-2">
          
          {/* Header Controls */}
          <div className="p-3 border-b bg-slate-50 flex justify-between items-center">
              <div className="flex gap-2">
                  <button onClick={() => setShowCloseSessionModal(true)} className="p-2 rounded-lg bg-red-100 text-red-600 hover:bg-red-200 transition" title="Clôturer Caisse"><Lock className="w-5 h-5"/></button>
                  <button onClick={handleExit} className="p-2 rounded-lg bg-slate-200 text-slate-600 hover:bg-slate-300 transition" title="Sortir"><ArrowLeft className="w-5 h-5"/></button>
              </div>
              <div className="flex gap-2">
                  <button onClick={() => setShowHistoryModal(true)} className="px-3 py-2 rounded-lg bg-purple-100 text-purple-700 font-bold text-xs flex items-center gap-1 hover:bg-purple-200 transition">
                      <Receipt className="w-4 h-4" /> <span className="hidden md:inline">Transac.</span>
                  </button>
                  {heldCarts.length > 0 && (
                      <button onClick={() => setShowHeldCartsModal(true)} className="px-3 py-2 rounded-lg bg-yellow-100 text-yellow-700 font-bold text-xs flex items-center gap-1 hover:bg-yellow-200 transition animate-pulse">
                          <History className="w-4 h-4" /> ({heldCarts.length})
                      </button>
                  )}
                  <button onClick={handleHoldCart} disabled={cart.length===0} className="p-2 rounded-lg bg-blue-100 text-blue-600 hover:bg-blue-200 transition disabled:opacity-50" title="Mettre en attente"><PauseCircle className="w-5 h-5"/></button>
              </div>
          </div>

          {/* Client Selector */}
          <div onClick={() => setShowClientModal(true)} className={`mx-4 mt-4 p-3 border rounded-xl cursor-pointer flex items-center justify-between hover:bg-slate-50 transition ${selectedClient ? getTierStyle(selectedClient.tier) : 'bg-slate-50 border-slate-200'}`}>
              <div className="flex items-center gap-3">
                  <div className={`text-white p-2 rounded-lg ${selectedClient ? (selectedClient.tier === PricingTier.RETAIL ? 'bg-blue-600' : selectedClient.tier === PricingTier.WHOLESALE ? 'bg-orange-500' : 'bg-purple-600') : 'bg-slate-400'}`}>
                      <User className="w-5 h-5" />
                  </div>
                  <div>
                      <p className="font-bold text-sm">{selectedClient ? selectedClient.storeName : 'Client de passage'}</p>
                      <p className="text-xs opacity-75">
                          {selectedClient ? getTierLabel(selectedClient.tier) : 'Tarif Détail'}
                      </p>
                  </div>
              </div>
              <div className="flex items-center gap-2">
                  <span className="hidden lg:inline text-[10px] font-bold text-slate-400 bg-white px-1.5 py-0.5 rounded border border-slate-200">F4</span>
                  <RefreshCw className="w-4 h-4 text-slate-400" />
              </div>
          </div>

          {/* Cart Items */}
          <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {cart.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-slate-300">
                      <ShoppingCart className="w-16 h-16 mb-4 opacity-50" />
                      <p className="font-bold text-lg">Caisse Prête</p>
                  </div>
              ) : (
                  cart.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between p-3 bg-white border rounded-xl shadow-sm">
                          <div className="flex-1 min-w-0 pr-2">
                              <p className="font-bold text-slate-800 text-sm truncate">{item.product.name}</p>
                              <p className="text-xs text-slate-500">{formatPrice(item.product.prices[currentTier])} / u</p>
                          </div>
                          <div className="flex items-center gap-3">
                              {/* Rule 5: Direct Input for Qty */}
                              <div className="flex items-center border rounded-lg bg-slate-50">
                                  <button onClick={() => updateQty(item.product.id, -1)} className="p-2 hover:bg-slate-200 rounded-l"><Minus className="w-4 h-4 text-slate-600" /></button>
                                  <input 
                                      type="number" 
                                      className="w-16 p-1 text-center font-bold bg-transparent outline-none" 
                                      value={item.qty} 
                                      onChange={(e) => setItemQty(item.product.id, parseInt(e.target.value) || 1)}
                                      inputMode="numeric"
                                  />
                                  <button onClick={() => updateQty(item.product.id, 1)} className="p-2 hover:bg-slate-200 rounded-r"><Plus className="w-4 h-4 text-slate-600" /></button>
                              </div>
                              <span className="font-bold text-slate-900 w-16 text-right hidden md:block">{formatPrice(item.product.prices[currentTier] * item.qty)}</span>
                              <button onClick={() => removeFromCart(item.product.id)} className="text-red-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
                          </div>
                      </div>
                  ))
              )}
          </div>

          {/* Totals & Pay */}
          <div className="p-6 bg-slate-50 border-t space-y-3">
              <div className="flex justify-between text-2xl font-black text-slate-900">
                  <span>Total</span>
                  <span>{formatPrice(cartTotal)}</span>
              </div>
              
              <div className="grid grid-cols-4 gap-2 pt-2">
                  <button onClick={() => setCart([])} className="col-span-1 py-4 rounded-xl font-bold text-red-600 bg-red-50 hover:bg-red-100 border border-red-100 flex items-center justify-center"><Trash2 className="w-6 h-6"/></button>
                  <button onClick={handleCheckout} className="col-span-3 py-4 rounded-xl font-bold text-white bg-green-600 hover:bg-green-700 shadow-lg flex items-center justify-center gap-2 text-xl relative overflow-hidden group">
                      <span className="hidden lg:inline absolute right-2 top-2 text-[10px] opacity-50 bg-black/20 px-1 rounded">F9</span>
                      <CheckCircle className="w-6 h-6" /> Encaisser
                  </button>
              </div>
          </div>
      </div>
      )}

      {/* MODALS */}
      
      {/* DIRECT PAYMENT MODAL */}
      {showDirectPaymentModal && (
          <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
               <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden">
                   <div className="p-4 border-b bg-indigo-50 flex justify-between items-center">
                       <h3 className="font-bold text-lg text-indigo-900 flex items-center gap-2"><Wallet className="w-5 h-5"/> Versement Direct</h3>
                       <button onClick={() => setShowDirectPaymentModal(false)}><X className="text-indigo-400 hover:text-indigo-600" /></button>
                   </div>
                   <div className="p-6 space-y-4">
                       <p className="text-sm text-slate-500 italic">Paiement sans achat. Si le client existe (Nom/Tel), il sera détecté auto.</p>
                       <div>
                           <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Téléphone *</label>
                           <input 
                                className="w-full p-3 border rounded-xl font-bold" 
                                placeholder="05/06/07..." 
                                value={directPaymentForm.phone}
                                onChange={e => setDirectPaymentForm({...directPaymentForm, phone: e.target.value})}
                                onBlur={handleDirectPaymentPhoneBlur}
                                inputMode="tel"
                           />
                       </div>
                       <div>
                           <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Nom Client *</label>
                           <input 
                                className="w-full p-3 border rounded-xl font-bold" 
                                placeholder="Nom du client" 
                                value={directPaymentForm.name}
                                onChange={e => setDirectPaymentForm({...directPaymentForm, name: e.target.value})}
                           />
                       </div>
                       <div>
                           <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Type Commerce (Obligatoire)</label>
                           <div className="grid grid-cols-3 gap-2">
                               <button 
                                    onClick={() => setDirectPaymentForm({...directPaymentForm, tier: PricingTier.RETAIL})}
                                    className={`p-2 rounded-lg font-bold text-xs border-2 transition ${directPaymentForm.tier === PricingTier.RETAIL ? 'border-blue-500 bg-blue-50 text-blue-700' : 'border-slate-100 text-slate-500'}`}
                                >
                                    Détail
                                </button>
                                <button 
                                    onClick={() => setDirectPaymentForm({...directPaymentForm, tier: PricingTier.WHOLESALE})}
                                    className={`p-2 rounded-lg font-bold text-xs border-2 transition ${directPaymentForm.tier === PricingTier.WHOLESALE ? 'border-orange-500 bg-orange-50 text-orange-700' : 'border-slate-100 text-slate-500'}`}
                                >
                                    Demi-Gros
                                </button>
                                <button 
                                    onClick={() => setDirectPaymentForm({...directPaymentForm, tier: PricingTier.VIP})}
                                    className={`p-2 rounded-lg font-bold text-xs border-2 transition ${directPaymentForm.tier === PricingTier.VIP ? 'border-purple-500 bg-purple-50 text-purple-700' : 'border-slate-100 text-slate-500'}`}
                                >
                                    Gros
                                </button>
                           </div>
                       </div>
                       <div>
                           <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Montant Versement *</label>
                           <input 
                                type="number" 
                                className="w-full p-3 border rounded-xl font-black text-xl text-center" 
                                placeholder="0.00"
                                value={directPaymentForm.amount}
                                onChange={e => setDirectPaymentForm({...directPaymentForm, amount: parseFloat(e.target.value) || 0})}
                           />
                       </div>
                       <button onClick={confirmDirectPayment} className="w-full bg-indigo-600 text-white py-4 rounded-xl font-bold shadow-lg hover:bg-indigo-700 mt-2">
                           Valider Versement
                       </button>
                   </div>
               </div>
          </div>
      )}

      {/* Product Modal */}
      {showProductModal && (
          <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
              <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
                  {/* ... Product Modal Content ... */}
                  <div className="p-4 border-b flex justify-between items-center bg-orange-50">
                      <h3 className="font-bold text-lg text-orange-900 flex items-center gap-2">
                          <Package className="w-5 h-5"/> {editingProduct ? 'Modifier Produit' : 'Nouveau Produit'}
                      </h3>
                      <button onClick={() => setShowProductModal(false)}><X className="text-orange-400 hover:text-orange-600" /></button>
                  </div>
                  <div className="p-6 overflow-y-auto space-y-4">
                      {/* Form Content */}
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

      {/* Paiement */}
      {showPaymentModal && (
          <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
              <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden max-h-screen overflow-y-auto">
                  <div className="p-6 text-center border-b bg-slate-50">
                      <h2 className="text-slate-500 font-bold uppercase tracking-wider text-sm mb-1">Total à payer</h2>
                      <p className="text-4xl font-black text-slate-900">{formatPrice(cartTotal)}</p>
                  </div>
                  
                  {/* Rule 5.1: 3 Specific Options */}
                  <div className="p-4 grid grid-cols-3 gap-2">
                       <button onClick={() => selectPaymentOption('CASH')} className={`p-3 rounded-xl border-2 flex flex-col items-center gap-1 transition ${paymentMethod === 'CASH' ? 'border-green-600 bg-green-50 text-green-700' : 'border-slate-200 hover:bg-slate-50'}`}>
                           <Banknote className="w-6 h-6"/> <span className="text-[10px] font-bold uppercase">Espèces</span>
                       </button>
                       <button onClick={() => selectPaymentOption('CREDIT')} className={`p-3 rounded-xl border-2 flex flex-col items-center gap-1 transition ${paymentMethod === 'CREDIT' ? 'border-red-600 bg-red-50 text-red-700' : 'border-slate-200 hover:bg-slate-50'}`}>
                           <CreditCard className="w-6 h-6"/> <span className="text-[10px] font-bold uppercase">Crédit</span>
                       </button>
                       <button onClick={() => selectPaymentOption('VERSEMENT')} className={`p-3 rounded-xl border-2 flex flex-col items-center gap-1 transition ${paymentMethod === 'VERSEMENT' ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 hover:bg-slate-50'}`}>
                           <Coins className="w-6 h-6"/> <span className="text-[10px] font-bold uppercase">Versement</span>
                       </button>
                  </div>

                  <div className="px-6 pb-2">
                      <label className="block text-left font-bold text-slate-700 mb-1">Montant Versé</label>
                      <input 
                          ref={tenderedInputRef}
                          type="number" 
                          className="w-full p-3 border rounded-xl text-xl font-bold text-center" 
                          value={tenderedAmount}
                          onChange={(e) => setTenderedAmount(parseFloat(e.target.value) || 0)}
                          onFocus={(e) => e.target.select()}
                          disabled={paymentMethod === 'CREDIT'}
                          inputMode="numeric"
                      />
                      
                      <div className="mt-2 flex justify-between items-center text-sm font-bold">
                          {debtAmount > 0 ? (
                               <span className="text-red-600">Reste dette: {formatPrice(debtAmount)}</span>
                          ) : (
                               <span className="text-green-600">Rendu: {formatPrice(changeAmount)}</span>
                          )}
                      </div>
                  </div>

                  {/* Rule 7: New Client Fields for Debt */}
                  {!selectedClient && (
                      <div className="px-6 py-2 bg-slate-50 border-t border-b border-slate-100">
                          <h4 className="text-xs font-bold uppercase text-slate-500 mb-2 flex items-center gap-1"><UserPlus className="w-4 h-4"/> Nouveau Client / Passage</h4>
                          
                          {isDebtTransaction ? (
                              <div className="p-2 bg-red-50 rounded border border-red-100 text-xs text-red-700 font-bold mb-2">
                                  Pour faire Crédit, Nom et Téléphone obligatoires.
                              </div>
                          ) : (
                               <div className="p-2 text-xs text-slate-400 italic mb-2">
                                  Optionnel pour paiement Cash.
                              </div>
                          )}

                          <div className="space-y-2">
                              <input 
                                  className="w-full p-2 border rounded-lg text-sm" 
                                  placeholder="Nom du Client" 
                                  value={newClientName}
                                  onChange={e => setNewClientName(e.target.value)}
                              />
                              <input 
                                  className="w-full p-2 border rounded-lg text-sm" 
                                  placeholder="Téléphone" 
                                  value={newClientPhone}
                                  onChange={e => setNewClientPhone(e.target.value)}
                                  inputMode="tel"
                              />
                              <div className="grid grid-cols-3 gap-2">
                                  <button onClick={() => setNewClientTier(PricingTier.RETAIL)} className={`p-2 text-xs font-bold border rounded ${newClientTier === PricingTier.RETAIL ? 'bg-blue-100 border-blue-300 text-blue-800' : 'bg-white border-slate-200'}`}>Détail</button>
                                  <button onClick={() => setNewClientTier(PricingTier.WHOLESALE)} className={`p-2 text-xs font-bold border rounded ${newClientTier === PricingTier.WHOLESALE ? 'bg-orange-100 border-orange-300 text-orange-800' : 'bg-white border-slate-200'}`}>Demi-Gros</button>
                                  <button onClick={() => setNewClientTier(PricingTier.VIP)} className={`p-2 text-xs font-bold border rounded ${newClientTier === PricingTier.VIP ? 'bg-purple-100 border-purple-300 text-purple-800' : 'bg-white border-slate-200'}`}>Gros</button>
                              </div>
                          </div>
                      </div>
                  )}

                  <div className="px-6 py-4">
                      <label className="flex items-center gap-2 cursor-pointer p-2 rounded-lg hover:bg-slate-50">
                          <input type="checkbox" checked={printReceipt} onChange={e => setPrintReceipt(e.target.checked)} className="w-5 h-5 rounded text-blue-600" />
                          <span className="font-bold text-slate-600 text-sm">Imprimer le reçu (Optionnel)</span>
                      </label>
                  </div>

                  <div className="p-6 pt-0">
                      <button 
                          disabled={!canValidatePayment}
                          onClick={confirmPayment} 
                          className={`w-full py-4 rounded-xl font-bold text-lg transition flex items-center justify-center gap-2 shadow-lg ${!canValidatePayment ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-slate-900 text-white hover:bg-black'}`}
                      >
                         <CheckCircle className="w-6 h-6"/> Valider
                      </button>
                      <button onClick={() => setShowPaymentModal(false)} className="w-full mt-4 text-slate-400 font-bold text-sm hover:text-slate-600">Annuler</button>
                  </div>
              </div>
          </div>
      )}

      {/* Clients Modal */}
      {showClientModal && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
              <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]">
                  <div className="p-4 border-b flex justify-between items-center">
                      <h3 className="font-bold text-lg">Sélectionner Client</h3>
                      <button onClick={() => setShowClientModal(false)}><X /></button>
                  </div>
                  <div className="p-4 bg-slate-50">
                      <input autoFocus placeholder="Rechercher client..." className="w-full p-3 border rounded-xl" onChange={(e) => setSearchTerm(e.target.value)} />
                  </div>
                  <div className="flex-1 overflow-y-auto p-2">
                      <button onClick={() => { setSelectedClient(null); setShowClientModal(false); }} className="w-full text-left p-4 hover:bg-blue-50 rounded-xl border border-dashed border-slate-300 mb-2 text-slate-500 font-bold">Client de Passage (Détail)</button>
                      {clients.filter(c => c.storeName.toLowerCase().includes(searchTerm.toLowerCase())).map(c => (
                          <button key={c.id} onClick={() => { setSelectedClient(c); setShowClientModal(false); }} className="w-full text-left p-4 hover:bg-blue-50 rounded-xl border border-transparent hover:border-blue-100 mb-2 flex justify-between items-center group">
                              <div><p className="font-bold text-slate-900 group-hover:text-blue-700">{c.storeName}</p><p className="text-xs text-slate-500">{c.phone}</p></div>
                              <span className={`px-2 py-1 rounded text-xs font-bold border ${getTierStyle(c.tier)}`}>
                                  {getTierLabel(c.tier)}
                              </span>
                          </button>
                      ))}
                  </div>
              </div>
          </div>
      )}

      {/* Clôture Caisse & Held Carts (Keep existing) */}
      {showCloseSessionModal && (
          <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
              <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl p-8 text-center">
                  <Lock className="w-16 h-16 text-red-500 mx-auto mb-4"/>
                  <h2 className="text-2xl font-bold text-slate-800 mb-2">Clôture de Caisse</h2>
                  <div className="bg-slate-50 p-4 rounded-xl mb-6 text-left">
                      <div className="flex justify-between text-sm mb-2"><span>Fond Initial:</span><span className="font-bold">{formatPrice(posSession?.openingFund || 0)}</span></div>
                      
                      {isAdmin ? (
                          <>
                              <div className="flex justify-between text-sm mb-2"><span>Encaissements Session:</span><span className="font-bold text-green-600">+{formatPrice(posSession?.totalCollected || 0)}</span></div>
                              <div className="border-t border-slate-200 my-2 pt-2 flex justify-between font-bold"><span>Théorique en Caisse:</span><span>{formatPrice((posSession?.openingFund || 0) + (posSession?.totalCollected || 0))}</span></div>
                          </>
                      ) : (
                          <div className="border-t border-slate-200 my-2 pt-2 text-center text-xs text-slate-500 italic">
                              Les totaux sont masqués. <br/> Veuillez compter le tiroir.
                          </div>
                      )}
                  </div>
                  <label className="block text-left font-bold text-slate-700 mb-2">Montant Compté (Réel)</label>
                  <input type="number" className="w-full p-3 border rounded-xl text-xl font-bold mb-6" placeholder="0.00" value={closingFund} onChange={e => setClosingFund(e.target.value)} autoFocus />
                  <button onClick={handleCloseSession} className="w-full bg-red-600 text-white py-4 rounded-xl font-bold hover:bg-red-700 transition">Confirmer Clôture</button>
                  <button onClick={() => setShowCloseSessionModal(false)} className="w-full mt-4 text-slate-400 hover:text-slate-600">Annuler</button>
              </div>
          </div>
      )}

       {showHeldCartsModal && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
              <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]">
                  <div className="p-4 border-b flex justify-between items-center bg-yellow-50">
                      <h3 className="font-bold text-lg text-yellow-800 flex items-center gap-2"><PauseCircle className="w-5 h-5"/> Paniers en attente</h3>
                      <button onClick={() => setShowHeldCartsModal(false)}><X /></button>
                  </div>
                  <div className="flex-1 overflow-y-auto p-4 space-y-3">
                      {heldCarts.map(hc => (
                          <div key={hc.id} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex justify-between items-center">
                              <div>
                                  <p className="font-bold text-slate-800">{hc.client ? hc.client.storeName : 'Client de passage'}</p>
                                  <p className="text-xs text-slate-500">{new Date(hc.savedAt).toLocaleTimeString()} - {hc.items.length} articles</p>
                              </div>
                              <div className="flex gap-2">
                                  <button onClick={() => deleteHeldCart(hc.id)} className="p-2 text-red-400 hover:bg-red-50 rounded-lg"><Trash2 className="w-4 h-4"/></button>
                                  <button onClick={() => handleResumeCart(hc)} className="px-4 py-2 bg-blue-600 text-white rounded-lg font-bold text-sm hover:bg-blue-700 flex items-center gap-2"><PlayCircle className="w-4 h-4"/> Reprendre</button>
                              </div>
                          </div>
                      ))}
                  </div>
              </div>
          </div>
      )}

      {/* Ticket Print Template (Invisible) */}
      <div className="hidden print:block print:w-[80mm] print:p-2 print:font-mono print:text-xs">
          <div className="text-center mb-4">
              <h1 className="text-xl font-bold">PROÉLEC</h1>
              <p>Tél: 05 50 00 00 00</p>
          </div>
          <div className="border-b border-dashed border-black my-2"></div>
          <div className="flex justify-between"><span>Date:</span><span>{new Date().toLocaleString()}</span></div>
          <div className="flex justify-between"><span>Ticket:</span><span>#{lastOrder?.id?.slice(-6)}</span></div>
          {selectedClient && <div className="flex justify-between"><span>Client:</span><span className="font-bold">{selectedClient.storeName}</span></div>}
          <div className="border-b border-dashed border-black my-2"></div>
          <table className="w-full text-left">
              <thead><tr><th>Qté</th><th>Art</th><th className="text-right">Total</th></tr></thead>
              <tbody>
                  {(lastOrder?.items || cart).map((item, i) => (
                      <tr key={i}>
                          <td>{item.qty}</td>
                          <td>{item.product.name.substring(0, 15)}</td>
                          <td className="text-right">{formatPrice(item.product.prices[currentTier] * item.qty)}</td>
                      </tr>
                  ))}
              </tbody>
          </table>
          <div className="border-b border-dashed border-black my-2"></div>
          <div className="flex justify-between text-lg font-bold"><span>TOTAL</span><span>{formatPrice(cartTotal)}</span></div>
          
          {lastOrder && (
              <div className="mt-2 text-sm">
                  <div className="flex justify-between"><span>Versé:</span><span>{formatPrice(lastOrder.paid)}</span></div>
                  {lastOrder.change > 0 && (
                      <div className="flex justify-between font-bold"><span>Rendu:</span><span>{formatPrice(lastOrder.change)}</span></div>
                  )}
                  {lastOrder.debt > 0 && (
                      <div className="flex justify-between font-bold mt-1 pt-1 border-t border-dashed border-black">
                          <span>RESTE À PAYER:</span><span>{formatPrice(lastOrder.debt)}</span>
                      </div>
                  )}
              </div>
          )}
          <div className="text-center mt-6"><p>Merci de votre visite !</p></div>
      </div>
    </div>
  );
};

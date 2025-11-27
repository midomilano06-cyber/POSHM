
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { LayoutGrid, ShoppingCart, Users, Truck, LogOut } from 'lucide-react';
import { useStore } from '../context/StoreContext';

const Dashboard: React.FC = () => {
    const navigate = useNavigate();
    const { logout, staffSession } = useStore();

    const handleLogout = () => {
        logout();
        navigate('/login');
    }

    return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 relative">
            <button onClick={handleLogout} className="absolute top-6 right-6 flex items-center gap-2 text-slate-500 hover:text-red-600 transition font-bold">
                <LogOut className="w-5 h-5"/> Déconnexion ({staffSession?.name})
            </button>

            <div className="max-w-4xl w-full">
                <div className="text-center mb-12">
                    <h1 className="text-4xl font-black text-slate-900 mb-2">ProÉlec Manager</h1>
                    <p className="text-slate-500">Sélectionnez votre interface de travail</p>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <button onClick={() => navigate('/pos')} className="bg-white p-8 rounded-3xl shadow-xl border border-transparent hover:border-blue-500 transition group text-left">
                        <div className="w-16 h-16 bg-blue-100 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition">
                            <ShoppingCart className="w-8 h-8 text-blue-600" />
                        </div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-2">Point de Vente</h2>
                        <p className="text-slate-500">Interface de caisse, ventes au comptoir et gestion des clients.</p>
                    </button>

                    <button onClick={() => navigate('/admin/dashboard')} className="bg-white p-8 rounded-3xl shadow-xl border border-transparent hover:border-purple-500 transition group text-left">
                        <div className="w-16 h-16 bg-purple-100 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition">
                            <LayoutGrid className="w-8 h-8 text-purple-600" />
                        </div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-2">Administration</h2>
                        <p className="text-slate-500">Gestion des stocks, statistiques, produits et équipes.</p>
                    </button>
                    
                     <button onClick={() => navigate('/field-ops-app-v2')} className="bg-white p-8 rounded-3xl shadow-xl border border-transparent hover:border-green-500 transition group text-left md:col-span-2">
                        <div className="w-16 h-16 bg-green-100 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition">
                            <Truck className="w-8 h-8 text-green-600" />
                        </div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-2">Opérations Terrain</h2>
                        <p className="text-slate-500">Interface pour les techniciens, suivi des livraisons et chantiers.</p>
                    </button>
                </div>
            </div>
        </div>
    );
};

export default Dashboard;

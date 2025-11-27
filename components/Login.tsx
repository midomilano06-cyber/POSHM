
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { Lock, Delete, ChevronRight } from 'lucide-react';

const Login: React.FC = () => {
    const { login } = useStore();
    const navigate = useNavigate();
    const [pin, setPin] = useState('');
    const [error, setError] = useState(false);

    const handleDigit = (digit: string) => {
        if (pin.length < 8) {
            setPin(prev => prev + digit);
            setError(false);
        }
    };

    const handleDelete = () => {
        setPin(prev => prev.slice(0, -1));
        setError(false);
    };

    const handleSubmit = (e?: React.FormEvent) => {
        e?.preventDefault();
        const success = login(pin);
        if (success) {
            navigate('/');
        } else {
            setError(true);
            setPin('');
        }
    };

    return (
        <div className="h-screen w-screen bg-slate-900 flex items-center justify-center">
            <div className="bg-white rounded-3xl p-8 w-full max-w-sm shadow-2xl border-t-4 border-blue-600">
                <div className="text-center mb-8">
                    <div className="w-16 h-16 bg-blue-600 rounded-2xl mx-auto flex items-center justify-center mb-4 shadow-lg shadow-blue-600/30">
                        <Lock className="w-8 h-8 text-white" />
                    </div>
                    <h1 className="text-2xl font-black text-slate-800">ProÉlec POS</h1>
                    <p className="text-slate-500 text-sm">Authentification Requise</p>
                </div>

                <div className="mb-8 relative">
                    <div className="flex justify-center gap-3 mb-2">
                        {[0, 1, 2, 3, 4, 5, 6, 7].map(i => (
                            <div key={i} className={`w-3 h-3 rounded-full transition-all duration-300 ${i < pin.length ? 'bg-blue-600 scale-110' : 'bg-slate-200'}`}></div>
                        ))}
                    </div>
                    {error && <p className="text-red-500 text-center text-xs font-bold absolute w-full -bottom-6 animate-pulse">Code PIN Incorrect</p>}
                </div>

                <div className="grid grid-cols-3 gap-4 mb-2">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(num => (
                        <button 
                            key={num} 
                            onClick={() => handleDigit(num.toString())}
                            className="h-16 rounded-xl bg-slate-50 hover:bg-blue-50 border border-slate-100 font-black text-2xl text-slate-700 active:scale-95 transition shadow-sm"
                        >
                            {num}
                        </button>
                    ))}
                    <button onClick={handleDelete} className="h-16 rounded-xl bg-red-50 hover:bg-red-100 border border-red-100 flex items-center justify-center text-red-500 active:scale-95 transition">
                        <Delete className="w-6 h-6" />
                    </button>
                    <button onClick={() => handleDigit('0')} className="h-16 rounded-xl bg-slate-50 hover:bg-blue-50 border border-slate-100 font-black text-2xl text-slate-700 active:scale-95 transition shadow-sm">
                        0
                    </button>
                    <button onClick={handleSubmit} className="h-16 rounded-xl bg-blue-600 hover:bg-blue-700 border border-blue-600 flex items-center justify-center text-white active:scale-95 transition shadow-lg shadow-blue-600/30">
                        <ChevronRight className="w-8 h-8" />
                    </button>
                </div>
            </div>
        </div>
    );
};

export default Login;

import React, { useState, useEffect } from 'react';
import { PlusCircle, Trash2, Send, Save, ReceiptText, LogOut, Mail, Printer } from 'lucide-react';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink, onAuthStateChanged, signOut } from 'firebase/auth';
import { db, auth } from './firebase';

const COCONUT_TYPES = [
  { id: 'gradeA', name: 'Grade A - Large', defaultPrice: 40 },
  { id: 'gradeB', name: 'Grade B - Medium', defaultPrice: 30 },
  { id: 'gradeC', name: 'Grade C - Small', defaultPrice: 20 },
  { id: 'water', name: 'Water Coconuts', defaultPrice: 25 },
];

function App() {
  const [user, setUser] = useState(null);
  const [email, setEmail] = useState('');
  const [emailSent, setEmailSent] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [items, setItems] = useState([
    { id: Date.now(), typeId: '', quantity: '', price: '' }
  ]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    // Check for Magic Link return
    if (isSignInWithEmailLink(auth, window.location.href)) {
      setAuthLoading(true);
      let emailForSignIn = window.localStorage.getItem('emailForSignIn');
      if (!emailForSignIn) {
        emailForSignIn = window.prompt('Please provide your email for confirmation');
      }
      if (emailForSignIn) {
        signInWithEmailLink(auth, emailForSignIn, window.location.href)
          .then((result) => {
            window.localStorage.removeItem('emailForSignIn');
            setUser(result.user);
            window.history.replaceState(null, '', window.location.pathname);
          })
          .catch((err) => {
            console.error(err);
            alert("Error signing in with magic link. The link may be expired.");
          })
          .finally(() => setAuthLoading(false));
      } else {
        setAuthLoading(false);
      }
    }

    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (!isSignInWithEmailLink(auth, window.location.href)) {
         setAuthLoading(false);
      }
    });
    return () => unsub();
  }, []);

  const sendMagicLink = async (e) => {
    e.preventDefault();
    setIsProcessing(true);
    const actionCodeSettings = { url: window.location.origin, handleCodeInApp: true };
    try {
      await sendSignInLinkToEmail(auth, email, actionCodeSettings);
      window.localStorage.setItem('emailForSignIn', email);
      setEmailSent(true);
    } catch (err) {
      console.error(err);
      alert("Failed to send magic link. Ensure 'Email Link' is enabled in Firebase Authentication.");
    } finally {
      setIsProcessing(false);
    }
  };

  // Billing Functions
  const calculateTotal = () => {
    return items.reduce((sum, item) => sum + ((parseFloat(item.quantity) || 0) * (parseFloat(item.price) || 0)), 0);
  };

  const handleItemChange = (id, field, value) => {
    setItems(items.map(item => {
      if (item.id === id) {
        const updatedItem = { ...item, [field]: value };
        if (field === 'typeId') {
          const typeDef = COCONUT_TYPES.find(t => t.id === value);
          if (typeDef) updatedItem.price = typeDef.defaultPrice;
        }
        return updatedItem;
      }
      return item;
    }));
  };

  const addItem = () => setItems([...items, { id: Date.now(), typeId: '', quantity: '', price: '' }]);
  const removeItem = (id) => { if (items.length > 1) setItems(items.filter(item => item.id !== id)); };

  const handleSaveBill = async () => {
    if (!customerName || !mobileNumber || items.length === 0 || !items[0].typeId) {
      alert("Please fill in all required fields.");
      return;
    }

    setIsSaving(true);
    try {
      await addDoc(collection(db, "transactions"), {
        customerName,
        mobileNumber,
        items: items.map(item => ({
          type: COCONUT_TYPES.find(t => t.id === item.typeId)?.name || 'Unknown',
          quantity: Number(item.quantity),
          price: Number(item.price),
          subtotal: Number(item.quantity) * Number(item.price)
        })),
        totalAmount: calculateTotal(),
        status: "Pending Payment",
        timestamp: serverTimestamp(),
        createdBy: user.uid
      });
      alert("Bill saved successfully!");
      setCustomerName(''); setMobileNumber('');
      setItems([{ id: Date.now(), typeId: '', quantity: '', price: '' }]);
    } catch (e) {
      console.error("Error saving: ", e);
      alert("Error saving bill.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleWhatsApp = () => {
    if (!customerName || !mobileNumber) { alert("Please enter customer details."); return; }
    let message = `*Invoice Receipt*\n\n*Customer:* ${customerName}\n*Items:*\n`;
    items.forEach(item => {
      const name = COCONUT_TYPES.find(t => t.id === item.typeId)?.name || 'Unknown';
      message += `- ${name} | ${item.quantity} x ₹${item.price} = ₹${(parseFloat(item.quantity) || 0) * (parseFloat(item.price) || 0)}\n`;
    });
    message += `\n*Total Amount: ₹${calculateTotal()}*\n\nThank you for your business!`;
    const waLink = `https://wa.me/91${mobileNumber}?text=${encodeURIComponent(message)}`;
    window.open(waLink, '_blank');
  };

  const handlePrint = () => {
    if (!customerName || items.length === 0 || !items[0].typeId) {
      alert("Please fill in customer and item details before printing.");
      return;
    }
    window.print();
  };

  if (authLoading && !user) {
    return <div className="min-h-screen flex items-center justify-center bg-gray-50">Loading...</div>;
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <div className="max-w-md w-full bg-white rounded-xl shadow-md p-6">
          <div className="flex justify-center mb-6">
            <Mail className="h-10 w-10 text-primary" />
          </div>
          <h2 className="text-2xl font-bold text-center text-gray-800 mb-6">Coconut App Login</h2>
          
          {!emailSent ? (
            <form onSubmit={sendMagicLink} className="space-y-4">
              <p className="text-sm text-gray-600 mb-4 text-center">Enter your email to securely log in via a Magic Link.</p>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email Address</label>
                <input 
                  type="email" 
                  required
                  placeholder="name@example.com"
                  className="w-full p-3 border border-gray-300 rounded-lg focus:ring-primary focus:border-primary outline-none"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                />
              </div>
              <button disabled={isProcessing} type="submit" className="w-full bg-primary text-white p-3 rounded-lg font-bold">
                {isProcessing ? 'Sending Link...' : 'Send Magic Link'}
              </button>
            </form>
          ) : (
            <div className="text-center space-y-4 py-4">
              <div className="bg-green-50 text-green-800 p-4 rounded-lg text-sm font-medium">
                Magic link sent! Please check your email inbox and click the link to instantly log in.
              </div>
              <button onClick={() => setEmailSent(false)} className="text-primary text-sm font-semibold hover:underline mt-4">
                Use a different email
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-24">
      <header className="bg-primary text-white p-4 shadow-md sticky top-0 z-10 flex items-center justify-between">
        <div className="flex items-center">
          <ReceiptText className="mr-2 h-6 w-6" />
          <h1 className="text-xl font-bold tracking-wide">Coconut Billing</h1>
        </div>
        <button onClick={() => signOut(auth)} className="text-white opacity-80 hover:opacity-100">
          <LogOut className="h-5 w-5" />
        </button>
      </header>

      <main className="max-w-md mx-auto p-4 space-y-6">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 space-y-4">
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider">Customer Details</h2>
          <div className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
              <input type="text" className="w-full p-3 border border-gray-300 rounded-lg focus:ring-primary outline-none" placeholder="Customer name" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Mobile Number</label>
              <input type="tel" className="w-full p-3 border border-gray-300 rounded-lg focus:ring-primary outline-none" placeholder="10-digit number" value={mobileNumber} onChange={(e) => setMobileNumber(e.target.value)} />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-4">Coconut Selection</h2>
          <div className="space-y-6">
            {items.map((item, index) => (
              <div key={item.id} className="relative p-4 border border-gray-100 bg-gray-50 rounded-lg space-y-3">
                {items.length > 1 && (
                  <button onClick={() => removeItem(item.id)} className="absolute top-2 right-2 p-2 text-red-500 bg-white rounded-full"><Trash2 className="h-4 w-4" /></button>
                )}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
                  <select className="w-full p-3 border border-gray-300 rounded-lg focus:ring-primary bg-white" value={item.typeId} onChange={(e) => handleItemChange(item.id, 'typeId', e.target.value)}>
                    <option value="" disabled>Select a grade...</option>
                    {COCONUT_TYPES.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Quantity</label>
                    <input type="number" className="w-full p-3 border border-gray-300 rounded-lg text-center font-bold focus:ring-primary" placeholder="Sacks/Pieces" value={item.quantity} onChange={(e) => handleItemChange(item.id, 'quantity', e.target.value)} />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Price (₹)</label>
                    <input type="number" className="w-full p-3 border border-gray-300 rounded-lg text-center font-bold focus:ring-primary" value={item.price} onChange={(e) => handleItemChange(item.id, 'price', e.target.value)} />
                  </div>
                </div>
              </div>
            ))}
          </div>
          <button onClick={addItem} className="mt-4 w-full py-3 flex text-primary font-semibold justify-center rounded-lg border-2 border-dashed border-primary hover:bg-teal-50">
            <PlusCircle className="mr-2 h-5 w-5" /> Add Item
          </button>
        </div>

        <div className="bg-primary/5 rounded-xl border border-primary/20 p-5 flex justify-between items-center shadow-sm">
          <span className="text-lg font-semibold text-gray-800">Grand Total</span>
          <span className="text-2xl font-black text-primary">₹{calculateTotal().toFixed(2)}</span>
        </div>
      </main>

      {/* Hidden printable bill - visible only when printing via @media print CSS */}
      <div id="print-bill">
        <div style={{maxWidth: '600px', margin: '0 auto', fontFamily: 'Arial, sans-serif', color: '#000'}}>
          {/* Header */}
          <div style={{textAlign: 'center', borderBottom: '3px double #000', paddingBottom: '12px', marginBottom: '16px'}}>
            <h1 style={{fontSize: '24px', fontWeight: 'bold', margin: 0}}>🥥 Coconut Wholesale</h1>
            <p style={{fontSize: '13px', margin: '4px 0 0'}}>Wholesale Dealer in Fresh Coconuts</p>
            <p style={{fontSize: '12px', margin: '2px 0 0', color: '#555'}}>Date: {new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })}</p>
          </div>

          {/* Bill To */}
          <div style={{marginBottom: '16px'}}>
            <p style={{fontWeight: 'bold', fontSize: '13px', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.5px'}}>Bill To:</p>
            <p style={{fontSize: '15px', fontWeight: 'bold', margin: '0'}}>{customerName}</p>
            <p style={{fontSize: '13px', color: '#444', margin: '2px 0 0'}}>{mobileNumber && `📞 ${mobileNumber}`}</p>
          </div>

          {/* Items Table */}
          <table style={{width: '100%', borderCollapse: 'collapse', marginBottom: '16px', fontSize: '13px'}}>
            <thead>
              <tr style={{backgroundColor: '#f3f4f6'}}>
                <th style={{border: '1px solid #ccc', padding: '8px', textAlign: 'left'}}>Item Description</th>
                <th style={{border: '1px solid #ccc', padding: '8px', textAlign: 'center'}}>Qty</th>
                <th style={{border: '1px solid #ccc', padding: '8px', textAlign: 'right'}}>Rate (₹)</th>
                <th style={{border: '1px solid #ccc', padding: '8px', textAlign: 'right'}}>Amount (₹)</th>
              </tr>
            </thead>
            <tbody>
              {items.filter(i => i.typeId).map((item, idx) => {
                const name = COCONUT_TYPES.find(t => t.id === item.typeId)?.name || 'Unknown';
                const subtotal = (parseFloat(item.quantity) || 0) * (parseFloat(item.price) || 0);
                return (
                  <tr key={idx} style={{backgroundColor: idx % 2 === 0 ? '#fff' : '#fafafa'}}>
                    <td style={{border: '1px solid #ccc', padding: '8px'}}>{name}</td>
                    <td style={{border: '1px solid #ccc', padding: '8px', textAlign: 'center'}}>{item.quantity}</td>
                    <td style={{border: '1px solid #ccc', padding: '8px', textAlign: 'right'}}>₹{item.price}</td>
                    <td style={{border: '1px solid #ccc', padding: '8px', textAlign: 'right'}}>₹{subtotal.toFixed(2)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr style={{backgroundColor: '#e5f7f5'}}>
                <td colSpan="3" style={{border: '1px solid #ccc', padding: '8px', fontWeight: 'bold', textAlign: 'right'}}>GRAND TOTAL</td>
                <td style={{border: '1px solid #ccc', padding: '8px', fontWeight: 'bold', textAlign: 'right', fontSize: '15px'}}>₹{calculateTotal().toFixed(2)}</td>
              </tr>
            </tfoot>
          </table>

          {/* Footer */}
          <div style={{borderTop: '1px dashed #999', paddingTop: '12px', marginTop: '8px', textAlign: 'center', fontSize: '12px', color: '#666'}}>
            <p style={{margin: 0}}>✅ Payment Status: <strong style={{color: '#dc2626'}}>Pending</strong></p>
            <p style={{margin: '6px 0 0'}}>Thank you for your business! 🙏</p>
          </div>
        </div>
      </div>

      <div className="fixed bottom-0 left-0 right-0 p-4 bg-white border-t border-gray-200 z-20">
        <div className="max-w-md mx-auto flex gap-2">
          <button onClick={handleSaveBill} disabled={isSaving} className="flex-1 min-h-[52px] bg-gray-800 text-white font-semibold rounded-xl flex items-center justify-center text-sm">
            <Save className="mr-1.5 h-4 w-4" /> {isSaving ? 'Saving...' : 'Save'}
          </button>
          <button onClick={handleWhatsApp} className="flex-1 min-h-[52px] bg-green-500 text-white font-semibold rounded-xl flex items-center justify-center text-sm">
            <Send className="mr-1.5 h-4 w-4" /> WhatsApp
          </button>
          <button onClick={handlePrint} className="flex-1 min-h-[52px] bg-blue-600 text-white font-semibold rounded-xl flex items-center justify-center text-sm">
            <Printer className="mr-1.5 h-4 w-4" /> Print
          </button>
        </div>
      </div>
    </div>
  );
}

export default App;

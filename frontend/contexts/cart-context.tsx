'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';

interface CartItem {
  id: string;
  productId: string;
  title: string;
  price: number;
  currency: string;
  image: string;
  quantity: number;
  selectedSize?: string;
  selectedColor?: string;
  selectedExtras?: { id: string; name: string; price: number }[];
  category?: string;
  /** When true, hide COD if this item has selected add-ons (product-level setting) */
  hideCodWhenAddOns?: boolean;
}

interface CartContextType {
  items: CartItem[];
  addItem: (item: CartItem) => void;
  removeItem: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  clearCart: () => void;
  getTotal: () => number;
  getItemCount: () => number;
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  storeSlug: string;
  setStoreSlug: (slug: string) => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [storeSlug, setStoreSlug] = useState('');
  const [isInitialized, setIsInitialized] = useState(false);

  // Load cart from localStorage on mount
  useEffect(() => {
    const loadCart = () => {
      try {
        const savedCart = localStorage.getItem('cart');
        const savedSlug = localStorage.getItem('cart-store-slug');
        if (savedCart) {
          const parsedCart = JSON.parse(savedCart);
          setItems(parsedCart);
        }
        if (savedSlug) {
          setStoreSlug(savedSlug);
        }
      } catch (e) {
        console.error('Error loading cart:', e);
      }
    };
    
    loadCart();
    setIsInitialized(true);
  }, []);
  
  // Reload cart from localStorage when drawer opens to ensure fresh data
  useEffect(() => {
    if (isOpen && isInitialized) {
      try {
        const savedCart = localStorage.getItem('cart');
        if (savedCart) {
          const parsedCart = JSON.parse(savedCart);
          setItems(parsedCart);
        }
      } catch (e) {
        console.error('Error reloading cart:', e);
      }
    }
  }, [isOpen, isInitialized]);

  // Save cart to localStorage when it changes
  useEffect(() => {
    if (isInitialized) {
      localStorage.setItem('cart', JSON.stringify(items));
      localStorage.setItem('cart-store-slug', storeSlug);
    }
  }, [items, storeSlug, isInitialized]);

  // Clear cart if store slug changes
  useEffect(() => {
    if (isInitialized && storeSlug) {
      const savedSlug = localStorage.getItem('cart-store-slug');
      if (savedSlug && savedSlug !== storeSlug) {
        setItems([]);
      }
    }
  }, [storeSlug, isInitialized]);

  const addItem = (item: CartItem) => {
    setItems(prev => {
      // Check if item already exists with same options
      const existingIndex = prev.findIndex(
        i => 
          i.productId === item.productId && 
          i.selectedSize === item.selectedSize && 
          i.selectedColor === item.selectedColor &&
          JSON.stringify(i.selectedExtras) === JSON.stringify(item.selectedExtras)
      );

      if (existingIndex > -1) {
        // Update quantity
        const updated = [...prev];
        updated[existingIndex].quantity += item.quantity;
        return updated;
      }

      // Add new item
      return [...prev, { ...item, id: `${item.productId}_${Date.now()}` }];
    });
  };

  const removeItem = (id: string) => {
    setItems(prev => prev.filter(item => item.id !== id));
  };

  const updateQuantity = (id: string, quantity: number) => {
    if (quantity < 1) {
      removeItem(id);
      return;
    }
    setItems(prev =>
      prev.map(item =>
        item.id === id ? { ...item, quantity } : item
      )
    );
  };

  const clearCart = () => {
    setItems([]);
  };

  const getTotal = () => {
    return items.reduce((total, item) => {
      let itemTotal = item.price * item.quantity;
      // Add extras
      if (item.selectedExtras) {
        const extrasTotal = item.selectedExtras.reduce((sum, extra) => sum + extra.price, 0);
        itemTotal += extrasTotal * item.quantity;
      }
      return total + itemTotal;
    }, 0);
  };

  const getItemCount = () => {
    return items.reduce((count, item) => count + item.quantity, 0);
  };

  return (
    <CartContext.Provider
      value={{
        items,
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
        getTotal,
        getItemCount,
        isOpen,
        setIsOpen,
        storeSlug,
        setStoreSlug,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
}

// Safe version that returns default values when CartProvider is not available
export function useCartSafe() {
  const context = useContext(CartContext);
  
  if (context === undefined) {
    // Return safe default values when CartProvider is not available
    return {
      items: [],
      addItem: () => {},
      removeItem: () => {},
      updateQuantity: () => {},
      clearCart: () => {},
      getTotal: () => 0,
      getItemCount: () => 0,
      isOpen: false,
      setIsOpen: () => {},
      storeSlug: '',
      setStoreSlug: () => {},
    };
  }
  
  return context;
}


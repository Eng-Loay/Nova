# Testing Guide - WhatsApp & Facebook Order Flow

## Quick Test Scenarios

### Scenario 1: New Order on WhatsApp ✅

**Steps:**
1. Send product image to WhatsApp bot
2. Bot analyzes and responds
3. Send: "عايز المنتج ده مقاس M"
4. Bot asks for shipping details
5. Send: "أحمد محمد\n١٥ شارع النيل، القاهرة\n01012345678"
6. Bot shows order confirmation summary
7. Send: "أكد الطلب"
8. **Expected Result:**
   - ✅ Bot immediately sends order number
   - ✅ Order appears in Orders page
   - ✅ Customer image visible in order details
   - ✅ Can click image to enlarge

### Scenario 2: Order Modification ✅

**Steps:**
1. Complete Scenario 1 first (create order)
2. Send: "عايز نفس المنتج بس مقاس L"
3. Send shipping info again
4. Send: "أكد"
5. **Expected Result:**
   - ✅ Bot asks: "لديك طلب سابق برقم ORDER-XXX. هل تريد: 1️⃣ تعديل الطلب السابق 2️⃣ إنشاء طلب جديد"
   - ✅ Send: "تعديل"
   - ✅ Same order number updated with new items
   - ✅ "Last Modified" date shows on order page

### Scenario 3: New Order (Not Modification) ✅

**Steps:**
1. Complete Scenario 1 first
2. Follow steps 2-4 from Scenario 2
3. When bot asks, send: "طلب جديد"
4. **Expected Result:**
   - ✅ New order created with different order number
   - ✅ Both orders visible in Orders page

### Scenario 4: Facebook Order Flow ✅

**Steps:**
1. Same as Scenario 1 but on Facebook Messenger
2. **Expected Result:**
   - ✅ Identical behavior to WhatsApp
   - ✅ No delays
   - ✅ Order confirmation immediate
   - ✅ Images collected and displayed

---

## Image Lightbox Testing

**On Order Page:**
1. Click any order with images
2. Scroll to "Customer Images" section
3. Click any customer image
4. **Expected:**
   - ✅ Full-screen lightbox opens
   - ✅ Image displayed large
   - ✅ X button to close
   - ✅ Click outside to close
5. Click product image in "Items" section
6. **Expected:**
   - ✅ Same lightbox behavior

---

## Edge Cases to Test

### Empty/Broken Images
- Send order with no images → Order page should not show customer images section
- Image URL broken → Image should hide gracefully, not show broken icon

### Multiple Images
- Send 5 images in conversation → All 5 should appear in order details
- Grid layout (3 columns) should display properly

### Modification Detection
- Send "غير الطلب" → Should detect as modification
- Send "change order" → Should detect as modification  
- Send "عايز منتج تاني" → Should ask (not auto-detect)

---

## Performance Checks

- [ ] WhatsApp order confirmation < 2 seconds
- [ ] Facebook order confirmation < 2 seconds
- [ ] Order page loads < 1 second
- [ ] Image lightbox opens instantly
- [ ] No console errors in browser
- [ ] No errors in backend logs

---

## Quick Debug Commands

```bash
# Watch backend logs
tail -f backend/logs/app.log | grep -E "(Order|WhatsApp|Facebook)"

# Check WhatsApp client status
grep "WhatsApp client" backend/logs/app.log | tail -20

# Check order creation
grep "Order created automatically" backend/logs/app.log | tail -10

# Check image collection
grep "Collected.*customer image" backend/logs/app.log | tail -10
```

---

## Common Issues & Solutions

### Issue: WhatsApp messages delayed
**Check:** 
```bash
grep "WhatsApp client not found" backend/logs/app.log
```
**Solution:** Reconnect WhatsApp in dashboard

### Issue: Images not showing
**Check:** Browser console for CORS errors
**Solution:** Images might be expired data URLs - send fresh images

### Issue: Order modification not working
**Check:**
```bash
grep "Existing order.*found" backend/logs/app.log
```
**Solution:** Ensure conversation has an existing order linked

---

## Success Criteria

✅ All scenarios pass
✅ No errors in logs
✅ Images display correctly
✅ Lightbox works smoothly
✅ WhatsApp = Facebook behavior
✅ Order modification works
✅ Last modified date shows

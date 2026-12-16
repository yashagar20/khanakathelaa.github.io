let script
const loadRazorpay = () => script ??= new Promise((ok, no) => {
  const s = document.createElement('script')
  s.src = 'https://checkout.razorpay.com/v1/checkout.js'
  s.onload = ok
  s.onerror = () => { script = null; s.remove(); no(new Error('The payment window did not load. Check your connection and try again.')) }
  document.head.append(s)
})

/** Opens Razorpay's own window. Card and UPI details are typed there and never touch this site. Resolves to the proof of payment, or null if closed. */
export async function openRazorpay(order, user) {
  await loadRazorpay()
  const { key, order_id, amount } = order.pay.checkout
  return new Promise((done) => new window.Razorpay({
    key, order_id, amount, currency: 'INR', name: 'Khana Ka Thela', description: `Order ${order.code} from ${order.stall.name}`,
    prefill: { name: user.name, email: user.email || undefined, contact: '+91' + order.address.phone }, theme: { color: '#E0283F' },
    timeout: Math.max(60, Math.round((order.pay.until - Date.now()) / 1000)), // never outlives the order
    handler: (r) => done({ payment_id: r.razorpay_payment_id, signature: r.razorpay_signature }),
    modal: { ondismiss: () => done(null) },
  }).open())
}

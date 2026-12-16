import { hashPassword } from './auth.js'

export const DEMO_LOGINS = {
  customer: { email: 'customer@demo.test', password: 'thela-demo' },
  owner: { email: 'owner@demo.test', password: 'thela-demo' },
}
// item: [section, name, price, veg, image, about, bestseller]
const V = 1, N = 0
const STALLS = [
  ['Idli Ka Thela', 'Connaught Place', ['South Indian', 'Breakfast'], 'photo-idli', '#1E8A4A', 10, 180, 12, 'Steamed fresh from seven in the morning.', [
    ['Idli', 'Idli', 120, V, 'photo-idli', 'Soft, fluffy idli served with green coconut chutney and hot sambhar.', 1],
    ['Idli', 'Podi Idli', 140, V, '', 'Mini idlis tossed in ghee and gunpowder masala.', 1],
    ['Idli', 'Rava Idli', 130, V, '', 'Semolina idli with cashew, curry leaf and mustard.'],
    ['Vada', 'Medu Vada', 110, V, '', 'Two crisp lentil vadas with sambhar.'],
    ['Vada', 'Sambhar Vada', 125, V, '', 'Vada soaked in a bowl of hot sambhar.'],
    ['Drinks', 'Filter Coffee', 50, V, '', 'Strong, milky, poured from a height.']]],
  ['Dosa Ka Thela', 'Karol Bagh', ['South Indian', 'Dosa'], 'photo-dosa', '#B3261E', 15, 280, 16, 'Every dosa is spread when you order it.', [
    ['Dosa', 'Dosa', 150, V, 'photo-dosa', 'Crispy dosa made in butter with green coconut chutney and hot sambhar.', 1],
    ['Dosa', 'Masala Dosa', 170, V, 'photo-dosa', 'Filled with turmeric potato and onion.', 1],
    ['Dosa', 'Mysore Masala Dosa', 190, V, '', 'Red garlic chutney spread inside, then potato.'],
    ['Dosa', 'Cheese Dosa', 200, V, '', 'A thin dosa with melted cheese.'],
    ['Uttapam', 'Onion Uttapam', 160, V, '', 'Thick and soft, with onion and green chilli.'],
    ['Drinks', 'Mango Shake', 110, V, 'd7', 'Alphonso pulp, milk and ice cream.']]],
  ['Pav Bhaji Ka Thela', 'Chandni Chowk', ['Street food', 'Pav bhaji'], 'photo-pb', '#D6263B', 10, 200, 0, 'One big tawa, a lot of butter.', [
    ['Pav bhaji', 'Pav Bhaji', 110, V, 'photo-pb', 'Two buttered pav with bhaji made from mixed vegetables and spices.', 1],
    ['Pav bhaji', 'Cheese Pav Bhaji', 150, V, 'photo-pb', 'The same bhaji under a layer of grated cheese.', 1],
    ['Pav bhaji', 'Jain Pav Bhaji', 120, V, '', 'No onion, no garlic, no potato.'],
    ['Pav bhaji', 'Extra Pav (2)', 30, V, '', 'Toasted in butter on the tawa.'],
    ['From the tawa', 'Tawa Pulao', 140, V, 'r1', 'Rice tossed on the same tawa with pav bhaji masala.']]],
  ['Maccroni Ka Dukaan', 'Hauz Khas', ['Pasta', 'Italian'], 'photo-pasta', '#0F6E84', 15, 360, 20, 'Pasta in red or white sauce, tossed to order.', [
    ['Pasta', 'Maccroni', 180, V, 'photo-pasta', 'In white or red sauce, with cheese, tomato and fresh vegetables.', 1],
    ['Pasta', 'Spaghetti Bolognese', 260, N, 'photo-m3', 'Minced chicken cooked slowly in tomato.'],
    ['Pasta', 'White Sauce Pasta', 210, V, '', 'Penne, mushroom, corn and black pepper.'],
    ['Sides', 'Garlic Bread', 110, V, '', 'Four slices with cheese.'],
    ['Drinks', 'Blue Lagoon', 120, V, 'd4', 'Lemon, soda and blue curaçao syrup. No alcohol.']]],
  ['Biryani Ka Thela', 'Chandni Chowk', ['Biryani', 'Mughlai'], 'r2', '#8A3B12', 20, 420, 8, 'Sealed handi, opened when your order comes in.', [
    ['Biryani', 'Chicken Dum Biryani', 260, N, 'r2', 'Basmati layered with chicken, saffron and fried onion.', 1],
    ['Biryani', 'Special Leg Biryani', 320, N, 'r3', 'A whole roasted chicken leg on spiced rice.', 1],
    ['Biryani', 'Veg Dum Biryani', 210, V, 'r1', 'Carrot, beans, peas and paneer.'],
    ['Rice', 'Matar Pulao', 150, V, 'r5', 'Basmati with green peas and whole spices.'],
    ['Rice', 'Prawn Fried Rice', 290, N, 'r4', 'Wok-tossed with egg, prawns and spring onion.'],
    ['Extras', 'Raita', 45, V, '', 'Curd with cucumber and roasted cumin.'],
    ['Extras', 'Coca-Cola', 40, V, 'd8', '300 ml can.']]],
  ['Tandoor Ka Thela', 'Karol Bagh', ['Tandoori', 'Starters'], 'c3', '#D6263B', 20, 500, 10, 'Charcoal tandoor, lit at noon.', [
    ['From the tandoor', 'Mixed Tandoori Platter', 520, N, 'c3', 'Tikka, seekh, wings and malai kebab with mint chutney. Feeds two.', 1],
    ['From the tandoor', 'Chicken Tikka Sizzler', 340, N, 'c6', 'Served on a hot iron plate with salad.', 1],
    ['Fried', 'Chicken 65', 260, N, 'c2', 'Curry leaf, red chilli and lime.'],
    ['Fried', 'Fried Chicken and Chips', 280, N, 'c7', 'Two pieces, a pile of chips and salad.'],
    ['Fried', 'Veg Manchurian', 190, V, 'c1', 'Vegetable balls in a dark soy and garlic sauce.'],
    ['Drinks', 'Pepsi', 40, V, 'd2', '300 ml can.']]],
  ['Curry Ka Thela', 'Lajpat Nagar', ['North Indian', 'Curry'], 'cu1', '#C65A00', 20, 450, 0, 'The gravy has been on since morning.', [
    ['Curry', 'Butter Chicken', 320, N, 'cu1', 'Tandoori chicken in tomato, butter and cream.', 1],
    ['Curry', 'Home-style Chicken Curry', 280, N, 'cu4', 'Leg pieces in onion and tomato gravy.'],
    ['Curry', 'Mutton Nihari', 380, N, 'cu5', 'Slow-cooked overnight, finished with ginger.', 1],
    ['Curry', 'Kadai Sabzi', 220, V, 'cu2', 'Potato, peppers and beans in kadai masala.'],
    ['Curry', 'Prawn Masala', 390, N, 'cu3', 'Prawns, coriander and green chilli.'],
    ['With it', 'Butter Naan', 45, V, '', 'One piece.'],
    ['With it', 'Jeera Rice', 130, V, 'r5', 'Basmati with cumin and ghee.']]],
  ['Machhli Ka Thela', 'Saket', ['Seafood', 'Grill'], 'fi3', '#123F73', 25, 700, 14, 'Today’s fish, grilled whole.', [
    ['Whole fish', 'Masala Grilled Fish', 460, N, 'fi3', 'Whole fish in red masala with salad and lemon.', 1],
    ['Whole fish', 'Tandoori Pomfret', 520, N, 'fi2', 'Marinated in ajwain and curd.'],
    ['Whole fish', 'Lemon Herb Trout', 540, N, 'fi4', 'Pan-grilled in butter.'],
    ['Plates', 'Seafood Platter', 890, N, 'fi1', 'Mussels, squid, prawns and fish. Feeds two.', 1],
    ['Plates', 'Prawn Coconut Curry Bowl', 420, N, 'cu6', 'Mushroom, tomato and prawns, with rice.']]],
  ['Salad Ka Thela', 'Hauz Khas', ['Healthy', 'Bowls'], 'home', '#3F8F2E', 10, 480, 6, 'Good food for a good mood.', [
    ['Salads', 'Grilled Chicken Salad', 260, N, 'home', 'Lettuce, cherry tomato and sliced chicken breast.', 1],
    ['Salads', 'Crouton Salad', 210, V, 'about', 'Tomato, lettuce, cheese and toasted bread.'],
    ['Bowls', 'Chicken Rice Bowl', 320, N, 'photo-m2', 'Red rice, corn, avocado and chicken.', 1],
    ['Bowls', 'Salmon Bowl', 450, N, 'photo-m4', 'Salmon, edamame, avocado and seaweed.'],
    ['Bowls', 'Sushi Plate', 490, N, 'photo-m1', 'Rolls, salmon and pickled vegetables.']]],
  ['Phal Ka Thela', 'Lajpat Nagar', ['Fruit', 'Healthy'], 'f10', '#1E8A4A', 5, 160, 0, 'Cut after you order, never before.', [
    ['Cut fruit', 'Watermelon', 60, V, 'f10', 'A big bowl with chaat masala on the side.', 1],
    ['Cut fruit', 'Pineapple', 80, V, 'f2', 'Cored and sliced.'],
    ['Cut fruit', 'Pomegranate', 110, V, 'f6', 'One full pomegranate, seeds only.'],
    ['Whole fruit', 'Strawberries', 140, V, 'f1', '250 g box.', 1],
    ['Whole fruit', 'Black Grapes', 90, V, 'f4', '500 g, seedless.'],
    ['Whole fruit', 'Bananas', 50, V, 'f9', 'Six pieces.']]],
  ['Kulfi Ka Thela', 'Connaught Place', ['Desserts', 'Ice cream'], 'i4', '#B5317A', 5, 240, 8, 'Open till the last scoop.', [
    ['Scoops', 'Three Scoop Bowl', 180, V, 'i4', 'Chocolate, vanilla and strawberry.', 1],
    ['Scoops', 'Strawberry Waffle Cup', 160, V, 'i5', 'Fresh strawberries in a waffle bowl.'],
    ['Scoops', 'Choco Dip Cone', 110, V, 'i3', 'Vanilla dipped in dark chocolate.', 1],
    ['Sundaes', 'Chocolate Sundae', 190, V, 'i2', 'Chocolate sauce, wafers and a cherry.'],
    ['Sundaes', 'Strawberry Sundae', 190, V, 'i7', 'Layered with strawberry sauce.'],
    ['Sundaes', 'Soft Serve Trio', 210, V, 'i6', 'Chocolate, mango and strawberry cups.']]],
]
const SAMPLE = [[5, 'Reached hot and well packed.'], [4, 'Tasty, though I would like it spicier.'], [5, 'Tastes like the real thela near my old school.'], [4, 'Good portion for the price.'], [3, 'Food was good but it came a little late.'], [5, ''], [4, ''], [5, 'Ordered twice this week already.']]

export async function seedDemo(db) {
  const pass = await hashPassword(DEMO_LOGINS.customer.password), now = Date.now()
  db.tx(() => {
    const user = (name, email, phone = '9000000000') => db.run('INSERT INTO users (name, email, phone, pass, created_at) VALUES (?, ?, ?, ?, ?)', name, email, phone, pass, now).lastInsertRowid
    const customer = user('Demo Customer', DEMO_LOGINS.customer.email)
    const owner = user('Demo Owner', DEMO_LOGINS.owner.email)
    db.run('INSERT INTO addresses (user_id, label, line, landmark, area, phone) VALUES (?, ?, ?, ?, ?, ?)', customer, 'Home', '12, Sample Apartments, Block B', 'Near the metro station', 'Connaught Place', '9000000000')
    const people = ['Asha', 'Ravi', 'Meher', 'Kabir', 'Nila', 'Joseph', 'Farah', 'Dev'].map((n, i) => user(n, `sample${i}@demo.test`))
    STALLS.forEach(([name, area, cuisines, image, color, prep, two, seats, about, items], i) => {
      const { lastInsertRowid: id } = db.run('INSERT INTO stalls (owner_id, slug, name, about, cuisines, area, image, color, prep_mins, cost_for_two, seats, is_open, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)',
        owner, name.toLowerCase().replaceAll(' ', '-'), name, about, JSON.stringify(cuisines), area, image, color, prep, two, seats, now)
      for (const [section, n, price, veg, img, text, best] of items) db.run('INSERT INTO items (stall_id, section, name, about, price, image, veg, bestseller) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, section, n, text, price, img, veg, best ?? 0)
      for (let r = 0; r < 4 + i % 4; r++) {
        const [rating, body] = SAMPLE[(i * 3 + r) % SAMPLE.length]
        db.run('INSERT INTO reviews (user_id, stall_id, rating, body, created_at) VALUES (?, ?, ?, ?, ?)', people[r], id, rating, body, now - (r * 3 + i + 1) * 864e5)
      }
    })
  })
}

/** Half a year of made-up past orders for the sample thelas, so the owner's charts have something to show. Development only. */
export function seedHistory(db) {
  const owner = db.get('SELECT id FROM users WHERE email = ?', DEMO_LOGINS.owner.email)
  if (!owner || db.get("SELECT 1 FROM orders WHERE code LIKE 'S%'")) return
  const people = db.all("SELECT id FROM users WHERE email LIKE 'sample%@demo.test'").map(u => u.id)
  if (!people.length) return
  let seed = 7
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = (a) => a[Math.floor(rand() * a.length)]
  const HOURS = [8, 9, 11, 12, 13, 13, 13, 14, 16, 18, 19, 19, 20, 20, 20, 21, 21, 22]
  const midnight = Math.floor((Date.now() + 198e5) / 864e5) * 864e5 - 198e5, address = JSON.stringify({ name: 'Sample order', label: 'Home', line: 'Sample address', landmark: '', area: 'Connaught Place', phone: '9000000000' })
  let n = 0
  db.tx(() => {
    for (const s of db.all('SELECT id, prep_mins FROM stalls WHERE owner_id = ?', owner.id)) {
      const items = db.all('SELECT id, name, price, veg, bestseller FROM items WHERE stall_id = ?', s.id)
      if (!items.length) continue
      const menu = items.flatMap(i => Array(i.bestseller ? 5 : 1).fill(i))
      for (let d = 180; d >= 0; d--) {
        const weekend = [0, 6].includes(new Date(midnight - d * 864e5 + 198e5).getUTCDay())
        const orders = Math.round((2 + (180 - d) / 60 + rand() * 3) * (weekend ? 1.6 : 1))
        for (let k = 0; k < orders; k++) {
          const at = midnight - d * 864e5 + pick(HOURS) * 36e5 + Math.floor(rand() * 36e5)
          if (at > Date.now() - 36e5) continue
          const lines = new Map()
          for (let j = 0; j < 1 + Math.floor(rand() * 3); j++) { const i = pick(menu); lines.set(i.id, { i, qty: 1 + (rand() > .75) }) }
          const subtotal = [...lines.values()].reduce((t, l) => t + l.i.price * l.qty, 0), discount = rand() > .7 ? Math.min(80, Math.round(subtotal * .2)) : 0, gst = Math.round((subtotal - discount) * .05)
          const id = db.run('INSERT INTO orders (code, user_id, stall_id, status, address, bill, payment, eta_mins, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', 'S' + String(++n).padStart(6, '0'), pick(people), s.id, 'delivered', address,
            JSON.stringify({ subtotal, discount, gst, delivery: 25, platform: 5, total: subtotal - discount + gst + 30 }), pick(['online', 'online', 'upi', 'cash']), 35, at).lastInsertRowid
          for (const { i, qty } of lines.values()) db.run('INSERT INTO order_items VALUES (?, ?, ?, ?, ?, ?)', id, i.id, i.name, i.price, qty, i.veg)
          db.run('INSERT INTO order_events VALUES (?, ?, ?)', id, 'placed', at); db.run('INSERT INTO order_events VALUES (?, ?, ?)', id, 'delivered', at + 35 * 6e4)
        }
      }
    }
  })
}

// Hand-picked lists. Each one is a filter, so the counts are always true.
export const COLLECTIONS = [
  { name: 'Top rated thelas', image: 'cu1', vegImage: 'cu2', query: 'top=1', test: s => s.rating >= 4.3 },
  { name: 'Pure veg favourites', image: 'photo-dosa', query: 'veg=1', test: s => s.pure_veg },
  { name: 'Full meal under ₹300 for two', image: 'photo-pb', query: 'cost=300', test: s => s.cost_for_two <= 300 },
  { name: 'Sweet endings', image: 'i5', query: 'food=Desserts', test: s => s.cuisines.includes('Desserts') },
]
export const CRAVINGS = [['Biryani', 'r2', 'r1'], ['Dosa', 'photo-dosa'], ['Pav Bhaji', 'photo-pb'], ['Butter Chicken', 'cu1'], ['Idli', 'photo-idli'], ['Pasta', 'photo-pasta'], ['Tandoori', 'c3'], ['Fish', 'fi3'], ['Salad', 'home'], ['Sundae', 'i7'], ['Manchurian', 'c1'], ['Shake', 'd7']]

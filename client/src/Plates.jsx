import { useStore } from './store.jsx'

const ALL = ['cu3', 'r1', 'home', 'cu2', 'cu4', 'fi1', 'about'], VEG = ['cu2', 'r1', 'about', 'cu2', 'r1', 'about', 'cu2']
/** The brand's signature: plates turning slowly on a dark table. */
export const Plates = () => <div className="table" aria-hidden="true">{(useStore().veg ? VEG : ALL).map((n, i) => <div key={i}><img src={`/cut/${n}.webp`} alt="" /></div>)}</div>

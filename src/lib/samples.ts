import samplePortrait from '../assets/images/sample_portrait_1797010744205.jpg';
import sampleSneaker from '../assets/images/sample_sneaker_1797010743650.jpg';
import sampleProduct from '../assets/images/sample_product_1797010743651.jpg';
import sampleCat from '../assets/images/sample_cat_1797010745244.jpg';
import type { SamplePhoto } from '../types';

export const SAMPLE_PHOTOS: SamplePhoto[] = [
  {
    id: 'portrait',
    label: 'Potret Studio',
    category: 'Rambut Detail',
    src: samplePortrait,
  },
  {
    id: 'sneaker',
    label: 'Sepatu Lari',
    category: 'Produk Katalog',
    src: sampleSneaker,
  },
  {
    id: 'product',
    label: 'Tumbler Kopi',
    category: 'Foto Produk',
    src: sampleProduct,
  },
  {
    id: 'cat',
    label: 'Kucing Bulu',
    category: 'Bulu Halus',
    src: sampleCat,
  },
];

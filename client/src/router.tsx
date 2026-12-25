import { createBrowserRouter } from 'react-router-dom';
import { RequireAuth } from '@/components/organisms/auth/RequireAuth';
import { RootLayout } from '@/components/templates/RootLayout';
import Cart from '@/pages/Cart';
import Catalogue from '@/pages/Catalogue';
import Checkout from '@/pages/Checkout';
import NotFound from '@/pages/NotFound';
import Order from '@/pages/Order';
import Orders from '@/pages/Orders';
import Product from '@/pages/Product';
import SignIn from '@/pages/SignIn';
import SignUp from '@/pages/SignUp';

/**
 * A data router, so navigation also works OUTSIDE React: `router.navigate` backs the `nav` port
 * that UI flows use (see main.tsx and infra/navPort.ts).
 *
 * The catalogue and the product pages are public. The cart, the checkout and the orders need a
 * signed-in customer (`RequireAuth` sends a visitor to `/login`).
 */
export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      { path: '/', element: <Catalogue /> },
      { path: '/products/:id', element: <Product /> },
      { path: '/login', element: <SignIn /> },
      { path: '/signup', element: <SignUp /> },
      { path: '/cart', element: <RequireAuth><Cart /></RequireAuth> },
      { path: '/checkout', element: <RequireAuth><Checkout /></RequireAuth> },
      { path: '/orders', element: <RequireAuth><Orders /></RequireAuth> },
      { path: '/orders/:id', element: <RequireAuth><Order /></RequireAuth> },

      { path: '*', element: <NotFound /> },
    ],
  },
]);

import { Suspense, lazy } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { AdminRoute } from '../components/auth/AdminRoute.jsx';
import { ProtectedRoute } from '../components/auth/ProtectedRoute.jsx';
import { VerifiedStudentRoute } from '../components/auth/VerifiedStudentRoute.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { AdminLayout } from '../layouts/AdminLayout.jsx';
import { DashboardLayout } from '../layouts/DashboardLayout.jsx';
import { PublicLayout } from '../layouts/PublicLayout.jsx';
import { CreateRentalListing } from '../pages/CreateRentalListing.jsx';
import { ForgotPassword } from '../pages/ForgotPassword.jsx';
import { Home } from '../pages/Home.jsx';
import { Login } from '../pages/Login.jsx';
import { NotFound } from '../pages/NotFound.jsx';
import { Register } from '../pages/Register.jsx';
import { RentalMarketplace } from '../pages/RentalMarketplace.jsx';
import { ResetPassword } from '../pages/ResetPassword.jsx';
import { VerifyEmail } from '../pages/VerifyEmail.jsx';

function lazyNamed(loader, exportName) {
  const LazyComponent = lazy(() =>
    loader().then((mod) => ({ default: mod[exportName] }))
  );
  return function SuspendedRoute() {
    return (
      <Suspense fallback={<Spinner fullHeight label="Loading page..." />}>
        <LazyComponent />
      </Suspense>
    );
  };
}

const AdminAnalytics = lazyNamed(() => import('../pages/AdminAnalytics.jsx'), 'AdminAnalytics');
const AdminAuditLogs = lazyNamed(() => import('../pages/AdminAuditLogs.jsx'), 'AdminAuditLogs');
const AdminCollegeStore = lazyNamed(() => import('../pages/AdminCollegeStore.jsx'), 'AdminCollegeStore');
const AdminDashboard = lazyNamed(() => import('../pages/AdminDashboard.jsx'), 'AdminDashboard');
const AdminDisputeDetail = lazyNamed(() => import('../pages/AdminDisputeDetail.jsx'), 'AdminDisputeDetail');
const AdminDisputes = lazyNamed(() => import('../pages/AdminDisputes.jsx'), 'AdminDisputes');
const AdminListings = lazyNamed(() => import('../pages/AdminListings.jsx'), 'AdminListings');
const AdminMarketplace = lazyNamed(() => import('../pages/AdminMarketplace.jsx'), 'AdminMarketplace');
const AdminModeration = lazyNamed(() => import('../pages/AdminModeration.jsx'), 'AdminModeration');
const AdminServices = lazyNamed(() => import('../pages/AdminServices.jsx'), 'AdminServices');
const AdminSettings = lazyNamed(() => import('../pages/AdminSettings.jsx'), 'AdminSettings');
const AdminTransactions = lazyNamed(() => import('../pages/AdminTransactions.jsx'), 'AdminTransactions');
const AdminUsers = lazyNamed(() => import('../pages/AdminUsers.jsx'), 'AdminUsers');
const BookingCheckout = lazyNamed(() => import('../pages/BookingCheckout.jsx'), 'BookingCheckout');
const BookingDetail = lazyNamed(() => import('../pages/BookingDetail.jsx'), 'BookingDetail');
const BookingHandover = lazyNamed(() => import('../pages/BookingHandover.jsx'), 'BookingHandover');
const BuyMarketplace = lazyNamed(() => import('../pages/BuyMarketplace.jsx'), 'BuyMarketplace');
const CollegeStore = lazyNamed(() => import('../pages/CollegeStore.jsx'), 'CollegeStore');
const CreateServiceListing = lazyNamed(() => import('../pages/CreateServiceListing.jsx'), 'CreateServiceListing');
const Dashboard = lazyNamed(() => import('../pages/Dashboard.jsx'), 'Dashboard');
const DisputeDetail = lazyNamed(() => import('../pages/DisputeDetail.jsx'), 'DisputeDetail');
const EditRentalListing = lazyNamed(() => import('../pages/EditRentalListing.jsx'), 'EditRentalListing');
const EditServiceListing = lazyNamed(() => import('../pages/EditServiceListing.jsx'), 'EditServiceListing');
const IncomingBookingRequests = lazyNamed(() => import('../pages/IncomingBookingRequests.jsx'), 'IncomingBookingRequests');
const IncomingServiceRequests = lazyNamed(() => import('../pages/IncomingServiceRequests.jsx'), 'IncomingServiceRequests');
const MessagesPage = lazyNamed(() => import('../pages/MessagesPage.jsx'), 'MessagesPage');
const MyBookings = lazyNamed(() => import('../pages/MyBookings.jsx'), 'MyBookings');
const MyDisputes = lazyNamed(() => import('../pages/MyDisputes.jsx'), 'MyDisputes');
const MyListings = lazyNamed(() => import('../pages/MyListings.jsx'), 'MyListings');
const MyMarketplace = lazyNamed(() => import('../pages/MyMarketplace.jsx'), 'MyMarketplace');
const MyReviews = lazyNamed(() => import('../pages/MyReviews.jsx'), 'MyReviews');
const MyServiceOrders = lazyNamed(() => import('../pages/MyServiceOrders.jsx'), 'MyServiceOrders');
const MyServices = lazyNamed(() => import('../pages/MyServices.jsx'), 'MyServices');
const NotificationsPage = lazyNamed(() => import('../pages/NotificationsPage.jsx'), 'NotificationsPage');
const AdminPrivacy = lazyNamed(() => import('../pages/AdminPrivacy.jsx'), 'AdminPrivacy');
const AdminReports = lazyNamed(() => import('../pages/AdminReports.jsx'), 'AdminReports');
const HelpCenter = lazyNamed(() => import('../pages/HelpCenter.jsx'), 'HelpCenter');
const PrivacyCenter = lazyNamed(() => import('../pages/PrivacyCenter.jsx'), 'PrivacyCenter');
const SavedItems = lazyNamed(() => import('../pages/SavedItems.jsx'), 'SavedItems');
const PrivacyPolicy = lazyNamed(() => import('../pages/PrivacyPolicy.jsx'), 'PrivacyPolicy');
const ProductDetail = lazyNamed(() => import('../pages/ProductDetail.jsx'), 'ProductDetail');
const Profile = lazyNamed(() => import('../pages/Profile.jsx'), 'Profile');
const PublicStudentProfile = lazyNamed(() => import('../pages/PublicStudentProfile.jsx'), 'PublicStudentProfile');
const PurchaseCheckout = lazyNamed(() => import('../pages/PurchaseCheckout.jsx'), 'PurchaseCheckout');
const PurchaseOrderDetail = lazyNamed(() => import('../pages/PurchaseOrderDetail.jsx'), 'PurchaseOrderDetail');
const RentalDetail = lazyNamed(() => import('../pages/RentalDetail.jsx'), 'RentalDetail');
const SecurityDeposits = lazyNamed(() => import('../pages/SecurityDeposits.jsx'), 'SecurityDeposits');
const SellListingWizard = lazyNamed(() => import('../pages/SellListingWizard.jsx'), 'SellListingWizard');
const ServiceDetail = lazyNamed(() => import('../pages/ServiceDetail.jsx'), 'ServiceDetail');
const ServiceMarketplace = lazyNamed(() => import('../pages/ServiceMarketplace.jsx'), 'ServiceMarketplace');
const ServiceOrderCheckout = lazyNamed(() => import('../pages/ServiceOrderCheckout.jsx'), 'ServiceOrderCheckout');
const ServiceOrderDeliver = lazyNamed(() => import('../pages/ServiceOrderDeliver.jsx'), 'ServiceOrderDeliver');
const ServiceOrderDetail = lazyNamed(() => import('../pages/ServiceOrderDetail.jsx'), 'ServiceOrderDetail');
const ServiceProviderProfile = lazyNamed(() => import('../pages/ServiceProviderProfile.jsx'), 'ServiceProviderProfile');
const TransactionHistory = lazyNamed(() => import('../pages/TransactionHistory.jsx'), 'TransactionHistory');
const VerificationPending = lazyNamed(() => import('../pages/VerificationPending.jsx'), 'VerificationPending');

export const routes = [
  {
    path: '/',
    element: <PublicLayout />,
    children: [
      { index: true, element: <Home /> },
      { path: 'login', element: <Login /> },
      { path: 'register', element: <Register /> },
      { path: 'verify-email', element: <VerifyEmail /> },
      { path: 'forgot-password', element: <ForgotPassword /> },
      { path: 'reset-password', element: <ResetPassword /> },
      { path: 'privacy', element: <PrivacyPolicy /> },
      { path: 'help', element: <HelpCenter /> },
      { path: 'buy', element: <BuyMarketplace /> },
      { path: 'rent', element: <RentalMarketplace /> },
      { path: 'rentals', element: <RentalMarketplace /> },
      { path: 'college-store', element: <CollegeStore /> },
      { path: 'products/:id', element: <ProductDetail /> },
      {
        path: 'sell',
        element: (
          <VerifiedStudentRoute>
            <SellListingWizard />
          </VerifiedStudentRoute>
        ),
      },
      {
        path: 'rentals/:id',
        element: (
          <VerifiedStudentRoute>
            <RentalDetail />
          </VerifiedStudentRoute>
        ),
      },
      { path: 'services', element: <ServiceMarketplace /> },
      {
        path: 'services/:id',
        element: (
          <VerifiedStudentRoute>
            <ServiceDetail />
          </VerifiedStudentRoute>
        ),
      },
      {
        path: 'profile/:userId',
        element: (
          <ProtectedRoute>
            <PublicStudentProfile />
          </ProtectedRoute>
        ),
      },
      {
        path: 'profile/services',
        element: (
          <VerifiedStudentRoute>
            <ServiceProviderProfile />
          </VerifiedStudentRoute>
        ),
      },
      {
        path: 'verification-pending',
        element: (
          <ProtectedRoute>
            <VerificationPending />
          </ProtectedRoute>
        ),
      },
      {
        path: 'profile',
        element: (
          <ProtectedRoute>
            <Profile />
          </ProtectedRoute>
        ),
      },
      { path: '*', element: <NotFound /> },
    ],
  },
  {
    path: '/dashboard',
    element: (
      <VerifiedStudentRoute>
        <DashboardLayout />
      </VerifiedStudentRoute>
    ),
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'marketplace', element: <MyMarketplace /> },
      { path: 'purchase-orders/:id', element: <PurchaseOrderDetail /> },
      { path: 'purchase-orders/:id/checkout', element: <PurchaseCheckout /> },
      { path: 'listings', element: <MyListings /> },
      { path: 'listings/new', element: <CreateRentalListing /> },
      { path: 'listings/:id/edit', element: <EditRentalListing /> },
      { path: 'bookings', element: <MyBookings /> },
      { path: 'booking-requests', element: <IncomingBookingRequests /> },
      { path: 'bookings/:id', element: <BookingDetail /> },
      { path: 'bookings/:id/checkout', element: <BookingCheckout /> },
      { path: 'bookings/:id/handover', element: <BookingHandover /> },
      { path: 'services', element: <MyServices /> },
      { path: 'services/new', element: <CreateServiceListing /> },
      { path: 'services/:id/edit', element: <EditServiceListing /> },
      { path: 'service-orders', element: <MyServiceOrders /> },
      { path: 'service-requests', element: <IncomingServiceRequests /> },
      { path: 'service-orders/:id', element: <ServiceOrderDetail /> },
      { path: 'service-orders/:id/checkout', element: <ServiceOrderCheckout /> },
      { path: 'service-orders/:id/deliver', element: <ServiceOrderDeliver /> },
      { path: 'transactions', element: <TransactionHistory /> },
      { path: 'deposits', element: <SecurityDeposits /> },
      { path: 'disputes', element: <MyDisputes /> },
      { path: 'disputes/:id', element: <DisputeDetail /> },
      { path: 'messages', element: <MessagesPage /> },
      { path: 'messages/:conversationId', element: <MessagesPage /> },
      { path: 'notifications', element: <NotificationsPage /> },
      { path: 'reviews', element: <MyReviews /> },
      { path: 'saved', element: <SavedItems /> },
      { path: 'privacy', element: <PrivacyCenter /> },
    ],
  },
  {
    path: '/admin',
    element: (
      <AdminRoute>
        <AdminLayout />
      </AdminRoute>
    ),
    children: [
      { index: true, element: <AdminDashboard /> },
      { path: 'college-store', element: <AdminCollegeStore /> },
      { path: 'analytics', element: <AdminAnalytics /> },
      { path: 'marketplace', element: <AdminMarketplace /> },
      { path: 'users', element: <AdminUsers /> },
      { path: 'listings', element: <AdminListings /> },
      { path: 'services', element: <AdminServices /> },
      { path: 'transactions', element: <AdminTransactions /> },
      { path: 'disputes', element: <AdminDisputes /> },
      { path: 'disputes/:id', element: <AdminDisputeDetail /> },
      { path: 'moderation', element: <AdminModeration /> },
      { path: 'privacy', element: <AdminPrivacy /> },
      { path: 'reports', element: <AdminReports /> },
      { path: 'audit-logs', element: <AdminAuditLogs /> },
      { path: 'settings', element: <AdminSettings /> },
    ],
  },
];

export const router = createBrowserRouter(routes);

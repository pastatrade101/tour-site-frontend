import type { Component } from 'svelte';
import {
  BedDouble,
  Bot,
  CalendarDays,
  CalendarRange,
  CircleDollarSign,
  CircleHelp,
  ClipboardList,
  Compass,
  GitCompare,
  LayoutTemplate,
  Heart,
  CreditCard,
  FileText,
  FolderTree,
  Gauge,
  Globe,
  Home,
  Hotel,
  Image,
  Images,
  LayoutDashboard,
  ChartColumnBig,
  Plug,
  ListCheck,
  Mail,
  Map,
  MapPin,
  MessageCircle,
  MessageCircleHeart,
  MessagesSquare,
  Newspaper,
  Palette,
  Plane,
  Route,
  ScrollText,
  Settings,
  ShieldCheck,
  Signpost,
  Star,
  Tags,
  TriangleAlert,
  Upload,
  Users,
  Waypoints
} from '@lucide/svelte';

/**
 * The CMS menu. `permission` is what the page's own data needs: the sidebar
 * leaves out pages the signed-in role cannot open, and the admin layout says so
 * to anyone who opens the address directly. The API checks the same keys, so
 * this list only decides what is shown.
 */
export type NavLink = {
  exact?: boolean;
  href: string;
  icon: Component;
  inactivePlaceholder?: boolean;
  label: string;
  permission: string;
};

export type NavGroup = {
  label: string;
  links: NavLink[];
};

export const groups: NavGroup[] = [
  {
    label: 'Dashboard',
    links: [
      { href: '/admin', permission: 'dashboard.view', label: 'Overview', icon: LayoutDashboard, exact: true },
      { href: '/admin/analytics', permission: 'dashboard.view', label: 'Analytics', icon: ChartColumnBig },
      { href: '/admin/attribution', permission: 'dashboard.view', label: 'Attribution', icon: Waypoints }
    ]
  },
  {
    label: 'Tour Management',
    links: [
      { href: '/admin/tours', permission: 'tours.view', label: 'Tours', icon: Map, exact: true },
      { href: '/admin/categories', permission: 'categories.view', label: 'Categories', icon: Tags },
      { href: '/admin/destinations', permission: 'destinations.view', label: 'Destinations', icon: MapPin },
      { href: '/admin/lodges', permission: 'lodges.view', label: 'Lodges & Camps', icon: Hotel },
      { href: '/admin/specialists', permission: 'specialists.view', label: 'Tour Specialists', icon: Users },
      { href: '/admin/activities', permission: 'activities.view', label: 'Activities', icon: Compass },
      { href: '/admin/trip-points', permission: 'trip_points.view', label: 'Start & End Points', icon: Plane },
      { href: '/admin/itineraries', permission: 'tours.view', label: 'Itineraries', icon: Route },
      { href: '/admin/available-dates', permission: 'tours.view', label: 'Available Dates', icon: CalendarDays },
      { href: '/admin/pricing-options', permission: 'tours.view', label: 'Pricing Options', icon: CircleDollarSign },
      { href: '/admin/exchange-rates', permission: 'exchange_rates.view', label: 'Exchange Rates', icon: CircleDollarSign },
      { href: '/admin/lodge-rates', permission: 'rates.view', label: 'Hotel Rates', icon: BedDouble },
      { href: '/admin/tour-details', permission: 'tours.view', label: 'Tour Details', icon: ListCheck },
      { href: '/admin/import', permission: 'tours.create', label: 'Import Content (CSV)', icon: Upload }
    ]
  },
  {
    label: 'Booking Management',
    links: [
      { href: '/admin/bookings', permission: 'bookings.view', label: 'Bookings', icon: ClipboardList },
      { href: '/admin/quotations', permission: 'quotations.view', label: 'Quotations', icon: FileText },
      { href: '/admin/payments', permission: 'payments.view', label: 'Payments', icon: CreditCard },
      { href: '/admin/messages', permission: 'messages.view', label: 'Messages', icon: Mail }
    ]
  },
  {
    label: 'Content Management',
    links: [
      { href: '/admin/blog', permission: 'blog.view', label: 'Blog', icon: Newspaper, exact: true },
      { href: '/admin/blog/categories', permission: 'blog.view', label: 'Blog Categories', icon: FolderTree },
      { href: '/admin/gallery', permission: 'gallery.view', label: 'Gallery', icon: Images },
      { href: '/admin/media', permission: 'media.view', label: 'Media Library', icon: Image },
      { href: '/admin/testimonials', permission: 'testimonials.view', label: 'Testimonials', icon: MessageCircleHeart },
      { href: '/admin/reviews', permission: 'reviews.view', label: 'Reviews', icon: Star },
      { href: '/admin/migration-calendar', permission: 'migration_calendar.view', label: 'Migration Calendar', icon: CalendarRange },
      { href: '/admin/faqs', permission: 'faqs.view', label: 'FAQs', icon: CircleHelp },
      { href: '/admin/safety', permission: 'safety_topics.view', label: 'Safety Guide', icon: ShieldCheck },
      { href: '/admin/travel-styles', permission: 'travel_styles.view', label: 'Travel Styles', icon: Heart },
      { href: '/admin/safari-packages', permission: 'safari_packages.view', label: 'Safari Packages', icon: LayoutTemplate },
      { href: '/admin/comparisons', permission: 'comparisons.view', label: 'Comparisons', icon: GitCompare },
      { href: '/admin/homepage', permission: 'homepage.view', label: 'Homepage', icon: Home }
    ]
  },
  {
    label: 'SEO',
    links: [
      { href: '/admin/seo', permission: 'page_seo.view', label: 'SEO Suite', icon: Gauge },
      { href: '/admin/page-seo', permission: 'page_seo.view', label: 'Page SEO', icon: Globe },
      { href: '/admin/redirects', permission: 'redirects.view', label: 'Redirects', icon: Signpost },
      { href: '/admin/error-logs', permission: 'error_logs.view', label: 'Error Logs', icon: TriangleAlert }
    ]
  },
  {
    label: 'AI System',
    links: [
      { href: '/admin/ai-conversations', permission: 'ai_conversations.view', label: 'AI Conversations', icon: Bot, exact: true },
      { href: '/admin/whatsapp', permission: 'ai_conversations.view', label: 'WhatsApp Inbox', icon: MessageCircle, exact: true },
      { href: '/admin/ai-usage', permission: 'ai_conversations.view', label: 'AI Usage & Cost', icon: CircleDollarSign }
    ]
  },
  {
    label: 'Administration',
    links: [
      { href: '/admin/users', permission: 'admin_users.view', label: 'Users', icon: Users },
      { href: '/admin/roles', permission: 'roles.view', label: 'Roles & Permissions', icon: ShieldCheck },
      { href: '/admin/branding', permission: 'settings.view', label: 'Branding', icon: Palette },
      { href: '/admin/settings', permission: 'settings.view', label: 'Settings', icon: Settings },
      { href: '/admin/settings/integrations', permission: 'settings.view', label: 'Integrations', icon: Plug },
      { href: '/admin/live-chat', permission: 'settings.view', label: 'Live chat', icon: MessagesSquare },
      { href: '/admin/audit-logs', permission: 'audit_logs.view', label: 'Audit Logs', icon: ScrollText }
    ]
  }
];

export const navigationLinks: NavLink[] = groups.flatMap((group) => group.links).filter((link) => !link.inactivePlaceholder);

/** The menu entry a page belongs to: the most specific match, so /admin/blog/categories is not /admin/blog. */
export const activeNavigation = (path: string): NavLink | undefined =>
  navigationLinks
    .filter((link) => path === link.href || (link.href !== '/admin' && path.startsWith(`${link.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0];

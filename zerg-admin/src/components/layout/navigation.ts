import {
  BarChart3,
  BookOpen,
  Coins,
  TicketPercent,
  CreditCard,
  Home,
  LayoutDashboard,
  Mail,
  MessageSquareQuote,
  MessagesSquare,
  MessageCircle,
  Wallet,
  Package,
  PanelTop,
  PanelBottom,
  ShoppingCart,
  Tag,
  Users,
  type LucideIcon, Zap, Newspaper, ReceiptText } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  description?: string;
  /** Contador en vivo junto al nombre (por ahora: chats sin leer). */
  badge?: "chat";
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

// Menú del panel agrupado por áreas del CRM.
export const navigation: NavGroup[] = [
  {
    title: "General",
    items: [{ href: "/", label: "Dashboard", icon: LayoutDashboard, description: "Resumen de ventas y actividad" }],
  },
  {
    title: "Catálogo",
    items: [
      { href: "/products", label: "Productos", icon: Package, description: "Servicios, imágenes y planes" },
      { href: "/categories", label: "Categorías", icon: Tag, description: "Organiza el catálogo" },
      { href: "/plans", label: "Planes", icon: CreditCard, description: "Duraciones y precios" },
    ],
  },
  {
    title: "Ventas y clientes",
    items: [
      { href: "/orders", label: "Órdenes", icon: ShoppingCart, description: "Pedidos, pagos y estados" },
      { href: "/chat", label: "Mensajes", icon: MessagesSquare, description: "Chat de soporte con clientes", badge: "chat" },
      { href: "/users", label: "Clientes", icon: Users, description: "Usuarios registrados" },
      { href: "/reviews", label: "Reseñas", icon: MessageSquareQuote, description: "Moderación de opiniones" },
      { href: "/proofs", label: "Pagos de clientes", icon: ReceiptText, description: "Capturas de pago que se muestran en la portada" },
      { href: "/loyalty", label: "Puntos y niveles", icon: Coins, description: "Reglas del programa y saldo de los clientes" },
      { href: "/coupons", label: "Cupones", icon: TicketPercent, description: "Códigos de descuento y cuánto se usan" },
      { href: "/offers", label: "Ofertas y packs", icon: Zap, description: "Ofertas con tiempo, packs y el código del día" },
      { href: "/news", label: "Novedades", icon: Newspaper, description: "Artículos y estrenos de la semana" },
      { href: "/subscribers", label: "Suscriptores", icon: Mail, description: "Boletín: correos suscritos y exportación" },
    ],
  },
  {
    title: "Contenido del sitio",
    items: [
      { href: "/content/brand", label: "Marca y header", icon: PanelTop, description: "Logo, anuncio y menú" },
      { href: "/content/home", label: "Portada", icon: Home, description: "Hero, tendencias y secciones" },
      { href: "/content/footer", label: "Contacto y pie", icon: PanelBottom, description: "Datos de contacto y pie de página" },
      { href: "/content/pages", label: "Páginas de ayuda", icon: BookOpen, description: "Cómo comprar (guías y videos), FAQ, garantía y textos legales" },
      { href: "/content/payments", label: "Pagos", icon: Wallet, description: "Yape, Plin, cuentas, Izipay y Binance" },
      { href: "/content/whatsapp", label: "WhatsApp", icon: MessageCircle, description: "Conexión con WhatsApp Business" },
      { href: "/content/analytics", label: "Analítica", icon: BarChart3, description: "Google Analytics 4" },
    ],
  },
];

export const allNavItems = navigation.flatMap((g) => g.items);

export function findNavItem(pathname: string) {
  return (
    allNavItems.find((i) => i.href === pathname) ??
    allNavItems.filter((i) => i.href !== "/" && pathname.startsWith(i.href)).sort((a, b) => b.href.length - a.href.length)[0]
  );
}

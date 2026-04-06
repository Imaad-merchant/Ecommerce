export interface ShopifyProduct {
  id: string;
  title: string;
  bodyHtml: string | null;
  handle: string;
  images: { src: string; altText?: string }[];
  variants: {
    id: string;
    price: string;
    compareAtPrice: string | null;
    inventoryQuantity: number;
  }[];
  productType: string | null;
  vendor: string | null;
  tags: string[];
  status: string;
}

export interface ShopifyOrder {
  id: string;
  name: string;
  totalPrice: string;
  subtotalPrice: string;
  currency: string;
  financialStatus: string;
  referringSite: string | null;
  landingPage: string | null;
  utmParameters?: {
    source?: string;
    medium?: string;
    campaign?: string;
    content?: string;
  };
  customer?: { email: string };
  lineItems: {
    productId: string | null;
    title: string;
    quantity: number;
    price: string;
  }[];
  createdAt: string;
}

export interface ShopifyConnection {
  domain: string;
  accessToken: string;
  scopes: string[];
}

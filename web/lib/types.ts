export const conditions = ["Like new", "Very good", "Good", "Fair"];
export const shapes = ["Round", "Square", "Rectangle", "Cat-eye", "Other"];
export const lenses = ["Frame only", "Single vision", "Progressive", "Bifocal", "Unknown"];
export const sorts = [["newest", "Newest first"], ["price-asc", "Price: low to high"], ["price-desc", "Price: high to low"]];

export interface Listing {
  id: string;
  title: string;
  brand: string;
  price: number;
  condition: string;
  shape: string;
  lens_type: string;
  seller_id: string;
  seller_name: string;
  city: string;
  active: boolean;
  photo_count: number;
}
export interface Eye {
  sphere: number;
  cylinder: number | null;
  axis: number | null;
  add: number | null;
}
export interface Detail extends Listing {
  description: string;
  saved: boolean;
  is_owner: boolean;
  can_sign_in_to_view: boolean;
  prescription: { right: Eye; left: Eye } | null;
}
export interface Market { items: Listing[]; has_more: boolean }
export interface Profile { id: string; display_name: string; city: string; bio: string }
export interface Account extends Profile { email: string }
export interface Inquiry {
  id: string;
  listing_id: string;
  title: string;
  body: string;
  reply: string | null;
  received: boolean;
  buyer_name: string;
  seller_name: string;
}
export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export const priceText = (amount: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount);
export const photoUrl = (id: string, position = 0) => "/api/listings/" + id + "/photos/" + position;
export const signIn = (path: string) => "/signin?next=" + encodeURIComponent(path);

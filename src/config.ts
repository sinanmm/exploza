/** Everything an enquiry needs. Leave whatsapp empty ('') to hide the WhatsApp button. */
export const contact = {
  /** Digits only, with country code. Same as the phone number, confirmed by Exploza. */
  whatsapp: '918089395242',
  email: 'info@explozatravels.com',
  /** Gets a copy of every enquiry sent by email. */
  copy: 'explozajourney@gmail.com',
};

/** Fair phases, used by the finder in the hero and by the enquiry form. */
export const phases = [
  { id: 1, dates: '15–19 April', goods: ['Electronics and home appliances', 'Electrical and lighting', 'Industrial machinery', 'Automobile and vehicle', 'Hardware and tools', 'New energy'] },
  { id: 2, dates: '23–27 April', goods: ['Home and kitchen', 'Furniture and interiors', 'Decoration and gifts', 'Building materials', 'Bathroom and sanitary', 'Garden and outdoor', 'Jewellery and watches', 'Prefabricated buildings'] },
  { id: 3, dates: '1–5 May', goods: ['Garments and fashion', 'Footwear and leather', 'Textiles and fabrics', 'Toys and baby', 'Cosmetics and personal care', 'Medical and healthcare', 'Sports and fitness', 'Food and agriculture', 'Office and stationery', 'Pet products'] },
];

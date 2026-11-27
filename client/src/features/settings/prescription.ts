export type PaperSize = 'A4' | 'A5' | 'Letter';
export interface RxLayout { headerLine: string; footer: string; disclaimer: string; paperSize: PaperSize; showQualifications: boolean; showRegistration: boolean; showSignature: boolean }
export interface RxSnapshot extends RxLayout { clinicName: string; clinicAddress: string; clinicPhone: string }

/** LIVE prescription layout. A prescription copies it when it is issued, so reprints always look as they did on the day. */
export const RX_LAYOUT: RxLayout = {
  headerLine: 'Your health, our priority', footer: 'Please bring this prescription to your next visit.', disclaimer: 'This prescription is valid for 30 days from the date of issue.',
  paperSize: 'A4', showQualifications: true, showRegistration: true, showSignature: true,
};
export const PAPER_WIDTH: Record<PaperSize, number> = { A4: 794, A5: 560, Letter: 816 }; // preview width in px (96 dpi)

import { defineColumns, RowChange } from 'sig-grid';
import { random } from './data';

export interface Payment {
  id: number;
  time: string;
  payer: string;
  payee: string;
  amount: number;
  status: 'pending' | 'settled' | 'refused';
}

const time = new Intl.DateTimeFormat('en-GB', { timeStyle: 'medium' });
export const paymentColumns = defineColumns<Payment>([
  { id: 'id', type: 'number', width: 130, format: { useGrouping: false }, header: { en: 'Payment', nl: 'Betaling', de: 'Zahlung', fr: 'Paiement', ar: 'الدفعة' } },
  { id: 'time', width: 110, header: { en: 'Time', nl: 'Tijd', de: 'Uhrzeit', fr: 'Heure', ar: 'الوقت' } },
  { id: 'payer', minWidth: 200, mobile: true, header: { en: 'Payer', nl: 'Betaler', de: 'Zahler', fr: 'Payeur', ar: 'الدافع' } },
  { id: 'payee', minWidth: 200, editable: true, mobile: true, header: { en: 'Payee', nl: 'Ontvanger', de: 'Empfänger', fr: 'Bénéficiaire', ar: 'المستفيد' } },
  {
    id: 'amount', type: 'number', width: 150, mobile: true, format: { minimumFractionDigits: 2, maximumFractionDigits: 2 },
    header: { en: 'Amount (EUR)', nl: 'Bedrag (EUR)', de: 'Betrag (EUR)', fr: 'Montant (EUR)', ar: 'المبلغ (يورو)' },
  },
  {
    id: 'status', width: 140, filter: 'set', mobile: true, header: { en: 'Status', nl: 'Status', de: 'Status', fr: 'Statut', ar: 'الحالة' },
    options: [
      { value: 'pending', label: { en: 'Pending', nl: 'In behandeling', de: 'Ausstehend', fr: 'En attente', ar: 'قيد الانتظار' } },
      { value: 'settled', label: { en: 'Settled', nl: 'Voltooid', de: 'Abgeschlossen', fr: 'Réglé', ar: 'تمت التسوية' } },
      { value: 'refused', label: { en: 'Refused', nl: 'Geweigerd', de: 'Abgelehnt', fr: 'Refusé', ar: 'مرفوض' } },
    ],
  },
]);

/** Simulated bank that streams payments as NDJSON: first the recent ones, then every new payment and change of status. */
export class PaymentServer {
  private readonly next = random(23);
  private payments: Payment[] = [];
  private id = 500_000;
  private stop?: () => void;

  constructor() {
    for (let i = 0; i < 400; i++) this.create();
    for (const payment of this.payments) payment.status = this.next() < 0.95 ? 'settled' : 'refused';
  }

  /** The connection breaks, as it does on a train. */
  drop(): void {
    this.stop?.();
  }

  /** What `fetch('/api/payments')` would return. */
  connect(signal: AbortSignal): Response {
    let timer: ReturnType<typeof setInterval>;
    const stream = new ReadableStream<Uint8Array>({
      start: (controller) => {
        const encoder = new TextEncoder();
        const send = (change: RowChange<Payment>) => controller.enqueue(encoder.encode(JSON.stringify(change) + '\n'));
        send({ reset: true, rows: this.payments });
        timer = setInterval(() => send(this.step()), 150);
        this.stop = () => {
          clearInterval(timer);
          controller.error(new Error('Connection lost'));
        };
        signal.addEventListener('abort', () => clearInterval(timer));
      },
      cancel: () => clearInterval(timer),
    });
    return new Response(stream);
  }

  private step(): RowChange<Payment> {
    const created = Array.from({ length: Math.ceil(this.next() * 3) }, () => this.create());
    const finished = this.payments
      .filter((payment) => payment.status === 'pending' && !created.includes(payment) && this.next() < 0.08)
      .map((payment) => Object.assign(payment, { status: this.next() < 0.93 ? 'settled' : 'refused' }));
    this.payments = this.payments.slice(-1000);
    return { rows: [...finished, ...created] };
  }

  private create(): Payment {
    const pick = <V>(list: readonly V[]) => list[Math.floor(this.next() * list.length)];
    const company = () => `${pick(['Alder', 'Bluestone', 'Cobalt', 'Harbour', 'Hillside', 'Juniper', 'Riverside'])} ${pick(['Bakery', 'Hotels', 'Insurance', 'Logistics', 'Retail', 'Software'])}`;
    const payment: Payment = {
      id: ++this.id, time: time.format(new Date()), payer: company(), payee: company(),
      amount: Math.round(100 + this.next() ** 3 * 2_000_000) / 100, status: 'pending',
    };
    this.payments.push(payment);
    return payment;
  }
}

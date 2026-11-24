import { Body, Controller, Get, NotFoundException, Param, ParseIntPipe, Post, Query, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import type { Response } from 'express';
import { Repository } from 'typeorm';
import { AppConfig } from '../app.config';
import { Public } from '../auth/decorators';
import { Payment } from '../database/entities';
import { PaymentStatus } from '../database/enums';
import { MockPaymentProvider } from './mock-payment.provider';

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** The fake gateway's pages. Only registered when PAYMENT_PROVIDER=mock (see payments.module). */
@Controller('payments/mock-checkout')
export class MockCheckoutController {
  constructor(
    private readonly mock: MockPaymentProvider,
    private readonly cfg: ConfigService<AppConfig, true>,
    @InjectRepository(Payment) private readonly repo: Repository<Payment>,
  ) {}

  private async open(id: number, ret: string, sig: string) {
    if (!this.mock.isValid(id, ret, sig)) throw new NotFoundException();
    const p = await this.repo.findOne({ where: { paymentId: id } });
    if (!p) throw new NotFoundException();
    return p;
  }

  @Public() @Get(':id')
  async page(@Param('id', ParseIntPipe) id: number, @Query('return') ret: string, @Query('sig') sig: string, @Res() res: Response) {
    const p = await this.open(id, ret, sig);
    const front = this.cfg.get('frontendOrigin', { infer: true });
    // Helmet blocks inline styles and form redirects by default; allow exactly what this page needs.
    res.setHeader('Content-Security-Policy', `default-src 'none'; style-src 'unsafe-inline'; form-action 'self' ${front}`);
    const hidden = `<input type="hidden" name="return" value="${esc(ret)}"><input type="hidden" name="sig" value="${esc(sig)}">`;
    res.type('html').send(`<!doctype html><html><head><meta charset="utf-8"><title>Test checkout</title>
<style>body{font-family:system-ui;background:#101010;color:#eee;display:grid;place-items:center;min-height:100vh;margin:0}
.c{background:#1b1b1b;border:1px solid #c9a24a;border-radius:12px;padding:32px;max-width:380px;text-align:center}
b{color:#c9a24a;font-size:28px}button{margin:6px;padding:10px 22px;border-radius:8px;border:0;font-size:16px;cursor:pointer}
.ok{background:#c9a24a}.no{background:#444;color:#eee}small{color:#999}</style></head><body><div class="c">
<h2>Test payment page</h2><p>Booking #${p.bookingId} · ${esc(p.method)}</p><p><b>${p.amount.toFixed(2)} ${esc(this.cfg.get('currency', { infer: true }))}</b></p>
<form method="post" action="">${hidden}<button class="ok" name="outcome" value="pay">Pay (test)</button><button class="no" name="outcome" value="fail">Fail (test)</button></form>
<small>Demo gateway: no real money moves.</small></div></body></html>`);
  }

  @Public() @Post(':id')
  async submit(@Param('id', ParseIntPipe) id: number, @Body() body: { return: string; sig: string; outcome: string }, @Res() res: Response) {
    const p = await this.open(id, body?.return, body?.sig);
    if (p.status === PaymentStatus.Pending) {
      await this.repo.update(p.paymentId, { status: body.outcome === 'pay' ? PaymentStatus.Authorized : PaymentStatus.Failed });
    }
    const url = new URL(body.return);
    url.searchParams.set('paymentId', String(p.paymentId));
    res.redirect(303, url.toString());
  }
}

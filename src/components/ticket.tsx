// 80 mm receipt layout (spec §7.4). Pure markup: used by the print route and the post-save preview.
import { useLocale, useTranslations } from "next-intl";
import { firstName, fmtDate, fmtDateTime, money } from "@/lib/format";
import { fromMillimes } from "@/lib/rules";
import type { OrderView } from "@/lib/order-view";

export function CustomerTicket({ o }: { o: OrderView }) {
  const t = useTranslations();
  const locale = useLocale();
  const counts = new Map<string, number>();
  o.items.forEach((i) => counts.set(i.name, (counts.get(i.name) ?? 0) + 1));
  return (
    <div className="ticket">
      <p className="t-center t-bold t-lg">{o.tenant.name}</p>
      {o.tenant.phone ? (
        <p className="t-center">
          {t("ticket.phone")} <bdi dir="ltr">{o.tenant.phone}</bdi>
        </p>
      ) : null}
      {o.tenant.address ? <p className="t-center t-sm">
          <bdi>{o.tenant.address}</bdi>
        </p> : null}
      <hr />
      <p className="t-center">{t("ticket.orderNumber")}</p>
      <p className="t-number">
        <bdi dir="ltr">{o.orderNumber}</bdi>
      </p>
      <p>
        {t("ticket.customer")}: {o.customer.name}
      </p>
      <p>
        {t("ticket.date")}: <bdi>{fmtDateTime(o.receivedAt, locale)}</bdi>
      </p>
      <p className="t-bold">
        {t("ticket.due")}: {fmtDate(o.dueAt, locale)}
        {o.express ? ` · ${t("common.express")}` : ""}
      </p>
      <hr />
      <p className="t-bold">{t("ticket.items", { count: o.items.length })}</p>
      <p>{[...counts.entries()].map(([n, c]) => `${c} × ${n}`).join(" · ")}</p>
      <hr />
      <table>
        <tbody>
          {o.deliveryM > 0 ? (
            <tr>
              <td>{t("ticket.delivery")}</td>
              <td className="t-end">
                <bdi dir="ltr">{money(fromMillimes(o.deliveryM))}</bdi>
              </td>
            </tr>
          ) : null}
          {Number(o.discount) > 0 ? (
            <tr>
              <td>{t("ticket.discount")}</td>
              <td className="t-end">
                <bdi dir="ltr">{money(o.discount)}</bdi>
              </td>
            </tr>
          ) : null}
          <tr className="t-bold">
            <td>{t("ticket.total")}</td>
            <td className="t-end">
              <bdi dir="ltr">{money(o.total)}</bdi>
            </td>
          </tr>
          <tr>
            <td>{t("ticket.paid")}</td>
            <td className="t-end">
              <bdi dir="ltr">{money(o.paid)}</bdi>
            </td>
          </tr>
          <tr className="t-bold">
            <td>{t("ticket.balance")}</td>
            <td className="t-end">
              <bdi dir="ltr">{fromMillimes(o.balanceM)}</bdi>
            </td>
          </tr>
        </tbody>
      </table>
      <p className="t-sm">{t("common.currency")}</p>
      <hr />
      <p className="t-sm">{o.tenant.tracking}</p>
      <p className="t-sm">{o.tenant.policy}</p>
      {o.tenant.openingHours ? (
        <p className="t-sm">
          {t("ticket.hours")}: <bdi dir="ltr">{o.tenant.openingHours}</bdi>
        </p>
      ) : null}
    </div>
  );
}

/** One workshop slip per workshop, so items processed elsewhere (e.g. carpets) travel with their own slip. */
export function WorkshopTicket({ o }: { o: OrderView }) {
  const groups = new Map<string, OrderView["items"]>();
  for (const i of o.items) groups.set(i.workshopId, [...(groups.get(i.workshopId) ?? []), i]);
  return (
    <>
      {[...groups.values()].map((items) => (
        <WorkshopSlip key={items[0].workshopId} o={o} items={items} workshop={groups.size > 1 ? items[0].workshop : null} />
      ))}
    </>
  );
}

function WorkshopSlip({ o, items, workshop }: { o: OrderView; items: OrderView["items"]; workshop: string | null }) {
  const t = useTranslations();
  const locale = useLocale();
  const remarks = items.some((i) => i.conditions.length || i.note);
  return (
    <div className="ticket">
      <p className="t-center t-bold">{t("ticket.workshopCopy")}</p>
      {workshop ? <p className="t-center t-bold t-lg">{workshop}</p> : null}
      <p className="t-number">
        <bdi dir="ltr">{o.orderNumber}</bdi>
      </p>
      <p className="t-bold t-lg">
        {t("ticket.due")}: {fmtDate(o.dueAt, locale)}
        {o.express ? ` · ${t("common.express")}` : ""}
      </p>
      <p>
        {t("ticket.items", { count: items.length })} · {firstName(o.customer.name)}
      </p>
      <hr />
      {items.map((i) => (
        <div key={i.id} className="t-item">
          <p>
            <bdi dir="ltr" className="t-bold">
              {i.code}
            </bdi>{" "}
            {i.name} · {t(`colours.${i.colour}`)}
          </p>
          <p className="t-sm">{i.serviceName}</p>
          {i.instructions.length ? <p className="t-bold">{i.instructions.map((x) => t(`instructions.${x}`)).join(" · ")}</p> : null}
          {i.conditions.length ? (
            <p>
              {t("ticket.remarks")}: {i.conditions.map((x) => t(`conditions.${x}`)).join(" · ")}
            </p>
          ) : null}
          {i.note ? <p>{i.note}</p> : null}
        </div>
      ))}
      <hr />
      {remarks ? (
        <>
          <p>{t("ticket.signature")}</p>
          <div className="t-sign" />
        </>
      ) : (
        <p>{t("ticket.noRemarks")}</p>
      )}
    </div>
  );
}

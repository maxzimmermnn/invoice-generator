import { collectInvoiceProblems, problemText } from './checklist.js';
import { normalizeCountry } from './countries.js';
import { dateCompact, normalizeVatId, xmlEsc } from './helpers.js';
import { tInvoice } from './i18n.js';
import { collectInvoice } from './invoice.js';
import { round2 } from './utils.js';

function legalIdXML(raw) {
  const id = String(raw).replace(/\s/g, '');
  const scheme = /^\d{9}$/.test(id) ? '0002' : /^\d{14}$/.test(id) ? '0009' : '';
  return `<ram:ID${scheme ? ` schemeID="${scheme}"` : ''}>${xmlEsc(id)}</ram:ID>`;
}

export function buildXML(invoice = collectInvoice()) {
  const { seller, buyer, number, date, deliveryEnd, due, currency, mode, note, totals } = invoice;
  const delivery = invoice.delivery || date;

  const blocking = collectInvoiceProblems(invoice).filter(p => p.blocking);
  if (blocking.length) throw new Error(blocking.map(problemText).join(' · '));

  const taxGroups = totals.groups;

  const reverseChargeNote = mode === 'S' ? '' : tInvoice('rc_note' + (mode === 'AE' ? '' : '_' + mode));

  const guidelineID = 'urn:cen.eu:en16931:2017';

  const itemsXML = invoice.items.map((it, i) => {
    const lineNet = round2((Number(it.qty) || 0) * (Number(it.price) || 0));
    const rate = mode === 'S' ? (Number(it.vat) || 0) : 0;
    return `
    <ram:IncludedSupplyChainTradeLineItem>
      <ram:AssociatedDocumentLineDocument>
        <ram:LineID>${i + 1}</ram:LineID>
      </ram:AssociatedDocumentLineDocument>
      <ram:SpecifiedTradeProduct>
        <ram:Name>${xmlEsc(it.desc || 'Leistung')}</ram:Name>
      </ram:SpecifiedTradeProduct>
      <ram:SpecifiedLineTradeAgreement>
        <ram:NetPriceProductTradePrice>
          <ram:ChargeAmount>${(Number(it.price) || 0).toFixed(2)}</ram:ChargeAmount>
        </ram:NetPriceProductTradePrice>
      </ram:SpecifiedLineTradeAgreement>
      <ram:SpecifiedLineTradeDelivery>
        <ram:BilledQuantity unitCode="${xmlEsc(it.unit || 'C62')}">${(Number(it.qty) || 0).toFixed(2)}</ram:BilledQuantity>
      </ram:SpecifiedLineTradeDelivery>
      <ram:SpecifiedLineTradeSettlement>
        <ram:ApplicableTradeTax>
          <ram:TypeCode>VAT</ram:TypeCode>
          <ram:CategoryCode>${mode}</ram:CategoryCode>${mode === 'O' ? '' : `
          <ram:RateApplicablePercent>${rate.toFixed(2)}</ram:RateApplicablePercent>`}
        </ram:ApplicableTradeTax>
        <ram:SpecifiedTradeSettlementLineMonetarySummation>
          <ram:LineTotalAmount>${lineNet.toFixed(2)}</ram:LineTotalAmount>
        </ram:SpecifiedTradeSettlementLineMonetarySummation>
      </ram:SpecifiedLineTradeSettlement>
    </ram:IncludedSupplyChainTradeLineItem>`;
  }).join('');

  const exemptionCodes = {
    AE: 'VATEX-EU-AE',
    Z: '',
    E: 'VATEX-EU-132',
    O: 'VATEX-EU-O',
  };

  const taxBreakdownXML = Object.values(taxGroups).map(g => `
      <ram:ApplicableTradeTax>
        <ram:CalculatedAmount>${g.amount.toFixed(2)}</ram:CalculatedAmount>
        <ram:TypeCode>VAT</ram:TypeCode>
        ${mode !== 'S' && mode !== 'Z' && reverseChargeNote ? `<ram:ExemptionReason>${xmlEsc(reverseChargeNote)}</ram:ExemptionReason>` : ''}
        <ram:BasisAmount>${g.basis.toFixed(2)}</ram:BasisAmount>
        <ram:CategoryCode>${mode}</ram:CategoryCode>
        ${exemptionCodes[mode] ? `<ram:ExemptionReasonCode>${exemptionCodes[mode]}</ram:ExemptionReasonCode>` : ''}${mode === 'O' ? '' : `
        <ram:RateApplicablePercent>${g.rate.toFixed(2)}</ram:RateApplicablePercent>`}
      </ram:ApplicableTradeTax>`).join('');

  const paymentMeansXML = seller.iban ? `
      <ram:SpecifiedTradeSettlementPaymentMeans>
        <ram:TypeCode>58</ram:TypeCode>
        <ram:Information>${xmlEsc(tInvoice('xml_sepa_info'))}</ram:Information>
        <ram:PayeePartyCreditorFinancialAccount>
          <ram:IBANID>${xmlEsc(seller.iban)}</ram:IBANID>
          ${seller.name ? `<ram:AccountName>${xmlEsc(seller.name)}</ram:AccountName>` : ''}
        </ram:PayeePartyCreditorFinancialAccount>
        ${seller.bic ? `<ram:PayeeSpecifiedCreditorFinancialInstitution><ram:BICID>${xmlEsc(seller.bic)}</ram:BICID></ram:PayeeSpecifiedCreditorFinancialInstitution>` : ''}
      </ram:SpecifiedTradeSettlementPaymentMeans>` : `
      <ram:SpecifiedTradeSettlementPaymentMeans>
        <ram:TypeCode>1</ram:TypeCode>
      </ram:SpecifiedTradeSettlementPaymentMeans>`;

  const estimateNumber = invoice.estimateRef?.number;
  const sellerOrderXML = estimateNumber ? `
      <ram:SellerOrderReferencedDocument>
        <ram:IssuerAssignedID>${xmlEsc(estimateNumber)}</ram:IssuerAssignedID>
      </ram:SellerOrderReferencedDocument>` : '';

  const notesXML = (mode !== 'S' || note) ? `
    <ram:IncludedNote>
      <ram:Content>${xmlEsc([note, reverseChargeNote].filter(Boolean).join(' · '))}</ram:Content>
      ${mode === 'AE' ? '<ram:SubjectCode>TXD</ram:SubjectCode>' : ''}
    </ram:IncludedNote>` : '';

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rsm:CrossIndustryInvoice
  xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100"
  xmlns:qdt="urn:un:unece:uncefact:data:standard:QualifiedDataType:100"
  xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100"
  xmlns:xs="http://www.w3.org/2001/XMLSchema"
  xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">
  <rsm:ExchangedDocumentContext>
    <ram:GuidelineSpecifiedDocumentContextParameter>
      <ram:ID>${guidelineID}</ram:ID>
    </ram:GuidelineSpecifiedDocumentContextParameter>
  </rsm:ExchangedDocumentContext>
  <rsm:ExchangedDocument>
    <ram:ID>${xmlEsc(number)}</ram:ID>
    <ram:TypeCode>380</ram:TypeCode>
    <ram:IssueDateTime>
      <udt:DateTimeString format="102">${dateCompact(date)}</udt:DateTimeString>
    </ram:IssueDateTime>${notesXML}
  </rsm:ExchangedDocument>
  <rsm:SupplyChainTradeTransaction>${itemsXML}
    <ram:ApplicableHeaderTradeAgreement>
      ${buyer.reference ? `<ram:BuyerReference>${xmlEsc(buyer.reference)}</ram:BuyerReference>` : ''}
      <ram:SellerTradeParty>
        <ram:Name>${xmlEsc(seller.name)}</ram:Name>
        ${(seller.siret || seller.name2) ? `
        <ram:SpecifiedLegalOrganization>${seller.siret ? `
          ${legalIdXML(seller.siret)}` : ''}${seller.name2 ? `
          <ram:TradingBusinessName>${xmlEsc(seller.name2)}</ram:TradingBusinessName>` : ''}
        </ram:SpecifiedLegalOrganization>` : ''}
        ${seller.phone || seller.email ? `
        <ram:DefinedTradeContact>
          <ram:PersonName>${xmlEsc(seller.name)}</ram:PersonName>
          ${seller.phone ? `<ram:TelephoneUniversalCommunication><ram:CompleteNumber>${xmlEsc(seller.phone)}</ram:CompleteNumber></ram:TelephoneUniversalCommunication>` : ''}
          ${seller.email ? `<ram:EmailURIUniversalCommunication><ram:URIID>${xmlEsc(seller.email)}</ram:URIID></ram:EmailURIUniversalCommunication>` : ''}
        </ram:DefinedTradeContact>` : ''}
        <ram:PostalTradeAddress>
          <ram:PostcodeCode>${xmlEsc(seller.zip)}</ram:PostcodeCode>
          <ram:LineOne>${xmlEsc(seller.line1)}</ram:LineOne>
          <ram:CityName>${xmlEsc(seller.city)}</ram:CityName>
          <ram:CountryID>${normalizeCountry(seller.country)}</ram:CountryID>
        </ram:PostalTradeAddress>
        ${seller.vat && mode !== 'O' ? `
        <ram:SpecifiedTaxRegistration>
          <ram:ID schemeID="VA">${xmlEsc(normalizeVatId(seller.vat))}</ram:ID>
        </ram:SpecifiedTaxRegistration>` : ''}
      </ram:SellerTradeParty>
      <ram:BuyerTradeParty>
        <ram:Name>${xmlEsc(buyer.name)}</ram:Name>
        ${(buyer.siret || buyer.name2) ? `
        <ram:SpecifiedLegalOrganization>${buyer.siret ? `
          ${legalIdXML(buyer.siret)}` : ''}${buyer.name2 ? `
          <ram:TradingBusinessName>${xmlEsc(buyer.name2)}</ram:TradingBusinessName>` : ''}
        </ram:SpecifiedLegalOrganization>` : ''}
        ${buyer.phone || buyer.email ? `
        <ram:DefinedTradeContact>
          <ram:PersonName>${xmlEsc(buyer.name)}</ram:PersonName>
          ${buyer.phone ? `<ram:TelephoneUniversalCommunication><ram:CompleteNumber>${xmlEsc(buyer.phone)}</ram:CompleteNumber></ram:TelephoneUniversalCommunication>` : ''}
          ${buyer.email ? `<ram:EmailURIUniversalCommunication><ram:URIID>${xmlEsc(buyer.email)}</ram:URIID></ram:EmailURIUniversalCommunication>` : ''}
        </ram:DefinedTradeContact>` : ''}
        <ram:PostalTradeAddress>
          <ram:PostcodeCode>${xmlEsc(buyer.zip)}</ram:PostcodeCode>
          <ram:LineOne>${xmlEsc(buyer.line1)}</ram:LineOne>
          <ram:CityName>${xmlEsc(buyer.city)}</ram:CityName>
          <ram:CountryID>${normalizeCountry(buyer.country)}</ram:CountryID>
        </ram:PostalTradeAddress>
        ${buyer.vat && mode !== 'O' ? `
        <ram:SpecifiedTaxRegistration>
          <ram:ID schemeID="VA">${xmlEsc(normalizeVatId(buyer.vat))}</ram:ID>
        </ram:SpecifiedTaxRegistration>` : ''}
      </ram:BuyerTradeParty>${sellerOrderXML}
    </ram:ApplicableHeaderTradeAgreement>
    <ram:ApplicableHeaderTradeDelivery>
      <ram:ActualDeliverySupplyChainEvent>
        <ram:OccurrenceDateTime>
          <udt:DateTimeString format="102">${dateCompact(delivery)}</udt:DateTimeString>
        </ram:OccurrenceDateTime>
      </ram:ActualDeliverySupplyChainEvent>
    </ram:ApplicableHeaderTradeDelivery>
    <ram:ApplicableHeaderTradeSettlement>
      <ram:InvoiceCurrencyCode>${xmlEsc(currency)}</ram:InvoiceCurrencyCode>${paymentMeansXML}${taxBreakdownXML}
      ${deliveryEnd && deliveryEnd !== invoice.delivery ? `
      <ram:BillingSpecifiedPeriod>${invoice.delivery ? `
        <ram:StartDateTime>
          <udt:DateTimeString format="102">${dateCompact(invoice.delivery)}</udt:DateTimeString>
        </ram:StartDateTime>` : ''}
        <ram:EndDateTime>
          <udt:DateTimeString format="102">${dateCompact(deliveryEnd)}</udt:DateTimeString>
        </ram:EndDateTime>
      </ram:BillingSpecifiedPeriod>` : ''}
      ${due ? `
      <ram:SpecifiedTradePaymentTerms>
        <ram:Description>${xmlEsc(tInvoice('xml_payable_by', { date: due }))}</ram:Description>
        <ram:DueDateDateTime>
          <udt:DateTimeString format="102">${dateCompact(due)}</udt:DateTimeString>
        </ram:DueDateDateTime>
      </ram:SpecifiedTradePaymentTerms>` : ''}
      <ram:SpecifiedTradeSettlementHeaderMonetarySummation>
        <ram:LineTotalAmount>${totals.net.toFixed(2)}</ram:LineTotalAmount>
        <ram:TaxBasisTotalAmount>${totals.net.toFixed(2)}</ram:TaxBasisTotalAmount>
        <ram:TaxTotalAmount currencyID="${xmlEsc(currency)}">${totals.tax.toFixed(2)}</ram:TaxTotalAmount>
        <ram:GrandTotalAmount>${totals.grand.toFixed(2)}</ram:GrandTotalAmount>
        <ram:DuePayableAmount>${totals.grand.toFixed(2)}</ram:DuePayableAmount>
      </ram:SpecifiedTradeSettlementHeaderMonetarySummation>
    </ram:ApplicableHeaderTradeSettlement>
  </rsm:SupplyChainTradeTransaction>
</rsm:CrossIndustryInvoice>`;

  return xml;
}

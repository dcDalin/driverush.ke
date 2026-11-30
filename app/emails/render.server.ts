/**
 * Turns an email component into the HTML a mail client reads, on the
 * server: a doctype and static markup (no React on the reader's side).
 */
import type * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const DOCTYPE =
  '<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">';

export function renderEmail(element: React.ReactElement): string {
  return DOCTYPE + renderToStaticMarkup(element);
}

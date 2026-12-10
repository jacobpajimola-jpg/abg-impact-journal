// The journal code was written against global React, ReactDOM and htm (as loaded from a CDN).
// Bundle them and expose the same globals so it runs unchanged.
import React from 'react';
import * as ReactDOMClient from 'react-dom/client';
import { createPortal } from 'react-dom';
import htm from 'htm';

window.React = React;
/* createRoot from react-dom/client, plus createPortal (floating menus are drawn above the page) */
window.ReactDOM = Object.assign({}, ReactDOMClient, {createPortal});
window.htm = htm;

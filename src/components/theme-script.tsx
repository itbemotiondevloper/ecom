"use client";

import { useEffect } from "react";

// Inline script that runs before paint to prevent dark-mode flash.
const script = `(function(){try{var t=localStorage.getItem('bemotion-theme');var d=t==='dark'||((!t||t==='system')&&window.matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;r.classList.toggle('dark',d);r.style.colorScheme=d?'dark':'light';}catch(e){}})();`;

export function ThemeScript() {
  useEffect(() => {
    // Execute the theme script on client only after mount to avoid hydration warnings
    const fn = new Function(script);
    fn();
  }, []);
  
  return null;
}

#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""Hamroh ilovasini brauzerda, GUI yoki terminalda ishga tushiradi."""

from pathlib import Path
import sys
import webbrowser


def main():
    """Brauzer, GUI yoki terminal interfeysini ishga tushiradi."""
    mode = sys.argv[1].lower() if len(sys.argv) > 1 else "web"

    if mode in ("web", "browser", "server"):
        page = Path(__file__).with_name("index.html").resolve()
        if not webbrowser.open(page.as_uri()):
            print(f"Brauzerda qo'lda oching: {page}")
        return

    if mode in ("cli", "terminal", "console"):
        from app import RideApp

        RideApp().main()
        return

    if mode in ("gui", "desktop"):
        import tkinter as tk

        from gui_app import RideGUI

        root = tk.Tk()
        app = RideGUI(root)
        root.protocol("WM_DELETE_WINDOW", app.on_close)
        root.mainloop()
        return

    print("Noto'g'ri rejim. Foydalanish:")
    print("  python hamroh.py web")
    print("  python hamroh.py gui")
    print("  python hamroh.py cli")


if __name__ == "__main__":
    main()

{{-- Shared <head> block: one place for fonts, theme colour and PWA tags. --}}
<meta name="csrf-token" content="{{ csrf_token() }}">
<meta name="theme-color" content="#FBF7F2">
<meta name="color-scheme" content="light">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<link rel="apple-touch-icon" href="{{ asset('icon-192.png') }}">
<link rel="manifest" href="{{ asset('manifest.json') }}">
<link rel="preconnect" href="https://fonts.bunny.net" crossorigin>
<link href="https://fonts.bunny.net/css?family=fraunces:400,500,600,500i|inter:400,500,600,700&display=swap" rel="stylesheet">

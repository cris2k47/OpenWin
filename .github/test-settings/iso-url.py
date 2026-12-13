# Temporary: prints the link to Windows 11 Enterprise's evaluation ISO, x64,
# in English (US), from Microsoft's Evaluation Center.
import html, re, urllib.request
page = urllib.request.urlopen('https://www.microsoft.com/en-us/evalcenter/download-windows-11-enterprise').read().decode('utf-8', 'replace')
for tag in re.findall(r'<a[^>]+>', page):
    label = re.search(r'aria-label="([^"]*)"', tag)
    link = re.search(r'href="([^"]*)"', tag)
    if label and link and 'Enterprise ISO 64-bit (en-US)' in html.unescape(label.group(1)):
        print(html.unescape(link.group(1)))
        break

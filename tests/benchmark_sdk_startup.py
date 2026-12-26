"""Compare signed-out readiness with identical real SDK bytes and controlled network delays."""
import argparse
import asyncio
import os
from pathlib import Path
from statistics import median
from urllib.parse import urlsplit

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[1]
SDK = ROOT / 'assets/vendor/firebase/10.14.1'
URL = 'https://dewey999.github.io/dp-capital/'


async def measure(browser, root, extra_ms):
    page = await browser.new_page()
    errors, scripts = [], []
    page.on('pageerror', lambda err: errors.append(str(err)))

    async def respond(route):
        url = urlsplit(route.request.url)
        delay = 35
        if url.hostname == 'www.gstatic.com' and url.path.startswith('/firebasejs/10.14.1/'):
            source = SDK / Path(url.path).name
            delay += extra_ms
        elif url.hostname == 'dewey999.github.io' and url.path.startswith('/dp-capital/'):
            source = root / (url.path[len('/dp-capital/'):] or 'index.html')
        else:
            return await route.abort()
        if not source.is_file() or not any(p in source.resolve().parents for p in (root, SDK)):
            return await route.abort()
        if source.name.startswith('firebase-'):
            scripts.append(source.name)
        await asyncio.sleep(delay / 1000)
        await route.fulfill(path=source)

    await page.route('**/*', respond)
    await page.add_init_script("""new MutationObserver(()=>{
        if(document.body?.classList.contains('auth-resolved') &&
           !document.getElementById('authSubmit').disabled)
            window.loginReady ??= performance.now();
    }).observe(document,{subtree:true,attributes:true,attributeFilter:['class','disabled']});""")
    await page.goto(URL)
    await page.wait_for_function('window.loginReady > 0', timeout=6000)
    assert await page.locator('#authSubmit').is_visible()
    assert await page.evaluate("firebase.SDK_VERSION === '10.14.1' && !firebase.auth().currentUser")
    assert sorted(scripts) == sorted(f.name for f in SDK.glob('*.js')), scripts
    assert not errors, errors
    result = await page.evaluate('loginReady')
    await page.wait_for_load_state('networkidle')
    await page.close()
    return result


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('baseline', type=Path)
    parser.add_argument('--runs', type=int, default=7)
    args = parser.parse_args()
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        for extra_ms in (0, 150):
            results = [[], []]
            roots = [args.baseline.resolve(), ROOT]
            for i in range(args.runs):
                for j in (i % 2, 1 - i % 2):
                    results[j].append(await measure(browser, roots[j], extra_ms))
            print('Extra SDK host delay (ms)', extra_ms, 'median baseline/candidate (ms)',
                  [round(median(values), 1) for values in results], flush=True)
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())

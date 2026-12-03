"""Preview regression: synthetic fixtures stay in this test's browser cache, never the database.
Run after lovable auth-session --json --self: python3 src/test/prime-preview.test.py
"""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright
from lovable_playwright_defaults import signed_in_context

OUTPUT = Path('/tmp/browser/prime-final')

async def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await signed_in_context(browser)
        page = await context.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        await page.goto('http://localhost:8080/workspace/prime-index', wait_until='domcontentloaded')
        await page.get_by_role('button', name='Save criteria', exact=True).wait_for(timeout=30000)
        assert await page.get_by_label('Eligible counties', exact=True).input_value() == 'DeKalb County Georgia'
        assert await page.get_by_label('Documented road access', exact=True).input_value() == 'true'
        assert await page.get_by_label('Maximum asking price plus known fees').input_value() == ''
        await page.get_by_text('No verified listings available.', exact=True).wait_for()
        assert await page.get_by_role('link', name='Detail', exact=True).count() == 0
        await page.screenshot(path=str(OUTPUT / 'real-empty.png'))
        await page.evaluate('''async () => {
            const el = document.querySelector('h1');
            let f = el[Object.keys(el).find(k => k.startsWith('__reactFiber'))];
            for (; f; f=f.return) {
                const client=f.memoizedProps?.client;
                if (client?.getQueryCache) { window.__testClient=client; break; }
            }
            const client=window.__testClient;
            if (!client) throw new Error('Query provider missing');
            const q=client.getQueryCache().getAll().find(q => q.queryKey[0]==='properties' && q.state.data?.length);
            const owner=q.queryKey[1];
            await client.cancelQueries({queryKey:['properties']});
            const promotion=client.getQueryData(['prime-promotion',owner]);
            window.__testOwner=owner;
            window.__testPromotion=promotion;
            window.__testParcel={...q.state.data[0],id:'00000000-0000-4000-8000-000000000001',user_id:owner,
                parcel_id:'TEST-AUTOMATED-ONLY',address:'Automated test fixture',county:'DeKalb County, GA',
                city:'Lithonia',property_type:'Single-Family Residential',acquisition_mode:'Fixed-Price Direct Purchase',
                is_post_auction_leftover:true,scheduled_for_auction:false,redemption_status:'over',
                readiness_bucket:'ready_now',asking_price:null,back_taxes:null,assessed_value:null,
                latitude:33.7748,longitude:-84.2963,price_status:'unverified'};
            client.setQueryData(['properties',owner],[window.__testParcel]);
            window.__testEvidence={id:'test-evidence',user_id:owner,property_id:window.__testParcel.id,
                county:'DeKalb County, GA',parcel_id:'TEST-AUTOMATED-ONLY',source_name:'Automated test only',
                source_url:'https://dekalbcountyga.gov/',direct_purchase_status:'available',
                verified_at:new Date(Date.now()-60000).toISOString(),expires_at:null,
                road_access_source_url:'https://dekalbcountyga.gov/road-record',recorded_at:new Date().toISOString()};
            client.setQueryData(['prime-promotion',owner],{...promotion,evidence:[window.__testEvidence]});
        }''')
        await page.get_by_role('link', name='Detail', exact=True).wait_for()
        assert await page.get_by_text('Discount:', exact=False).count() == 0
        marker = page.get_by_label('DeKalb County properties map', exact=True).locator('path.leaflet-interactive').first
        await marker.click(timeout=30000)
        popup = page.locator('.leaflet-popup-content')
        await popup.wait_for()
        assert 'Discount:' not in await popup.inner_text()
        await popup.screenshot(path=str(OUTPUT / 'popup.png'))
        await page.screenshot(path=str(OUTPUT / 'qualifying.png'))
        for label, change in [
            ('missing-access', {'road_access_source_url': None}),
            ('expired', {'expires_at': '2020-01-01T00:00:00Z'}),
            ('stale', {'verified_at': '2020-01-01T00:00:00Z'}),
            ('sold', {'direct_purchase_status': 'sold'}),
            ('withdrawn', {'direct_purchase_status': 'withdrawn'}),
            ('unverified', {'direct_purchase_status': 'unverified'}),
        ]:
            await page.evaluate('''change => window.__testClient.setQueryData(['prime-promotion',window.__testOwner],
                {...window.__testPromotion,evidence:[{...window.__testEvidence,...change}]})''', change)
            await page.get_by_text('No verified listings available.', exact=True).wait_for()
            assert await page.get_by_role('link', name='Detail', exact=True).count() == 0
            print('PASS exclusion:', label)
        await page.evaluate('''() => window.__testClient.setQueryData(['prime-promotion',window.__testOwner],
            {...window.__testPromotion,evidence:[]})''')
        await page.get_by_text('No verified listings available.', exact=True).wait_for()
        print('PASS exclusion: missing evidence')
        # Restore real data by reloading; no test writes or evidence ever leave this cache.
        await page.reload(wait_until='domcontentloaded')
        await page.get_by_text('No verified listings available.', exact=True).wait_for()
        await page.get_by_label('Show all county records', exact=False).check()
        assert await page.get_by_text('Discount: Unverified', exact=False).count() == 0
        await page.get_by_role('link', name='Detail', exact=True).first.click()
        await page.get_by_text('County Assessed Value', exact=True).wait_for()
        assert await page.get_by_text('Pennies-on-the-Dollar', exact=True).count() == 0
        await page.screenshot(path=str(OUTPUT / 'real-detail.png'))
        await page.goto('http://localhost:8080/workspace/prime-index', wait_until='domcontentloaded')
        await page.set_viewport_size({'width':390,'height':844})
        await page.get_by_text('No verified listings available.', exact=True).wait_for()
        assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        await page.screenshot(path=str(OUTPUT / 'mobile-empty.png'))
        assert not errors, errors
        print('PASS: eligible residential direct-purchase fixture visible; real criteria preserved; no unsupported card/detail discounts; mobile fits; no page errors; no database writes.')
        await browser.close()

if __name__ == '__main__':
    asyncio.run(main())

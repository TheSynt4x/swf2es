package
{
	import flash.display.*;
	import flash.filters.*;
	import flash.geom.*;

	// A displacement map's rect.
	public class Bitmaps extends Sprite
	{
		private var gone:BitmapData = new BitmapData(4, 4);

		public function Bitmaps()
		{
			gone.dispose();
			displacements();
		}

		private function attempt(name:String, f:Function):void
		{
			try
			{
				f();
				trace(name, "done");
			}
			catch (e:Error)
			{
				trace(name, e.message);
			}
		}

		private function displacements():void
		{
			const big:BitmapData = new BitmapData(100, 80);
			const middle:Rectangle = new Rectangle(40, 30, 20, 20);
			const red:BitmapData = new BitmapData(4, 4, false, 0xff0000);
			const origin:Point = new Point();
			for each (var mode:String in ["wrap", "color"])
			{
				trace(big.generateFilterRect(middle, new DisplacementMapFilter(red, origin, 1, 2, 100, 50, mode)));
			}
			trace(big.generateFilterRect(middle, new DisplacementMapFilter(red, origin, 3, 1, 100, 2.01, "color")));
			red.setPixel(3, 3, 0x808080);
			trace(big.generateFilterRect(middle, new DisplacementMapFilter(red, origin, 2, 2, 8, Infinity, "color")));
			const lost:DisplacementMapFilter = new DisplacementMapFilter(gone, origin, 1, 1, 100, 100, "color");
			trace(big.generateFilterRect(middle, lost), lost.mapBitmap);
			attempt("a disposed map's width", function():void { trace(lost.mapBitmap.width); });
		}
	}
}

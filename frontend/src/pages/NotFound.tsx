import { Link } from "react-router-dom";
import { BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 px-4 py-24 text-center">
      <BookOpen className="h-10 w-10 text-amber-400" aria-hidden />
      <h1 className="font-heading text-3xl font-semibold text-foreground">This page is off the shelf</h1>
      <p className="text-sm leading-relaxed text-muted-foreground">
        The page you're looking for doesn't exist — but the catalogue is right over there.
      </p>
      <Button render={<Link to="/" />} variant="outline" className="font-semibold" data-testid="notfound-home-button">
        Back to the homepage
      </Button>
    </div>
  );
}
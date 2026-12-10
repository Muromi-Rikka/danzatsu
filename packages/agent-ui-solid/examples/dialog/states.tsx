import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
} from "@danzatsu/agent-ui-solid/dialog";

export default function Example() {
  return (
    <Dialog>
      <DialogPortal inline>
        <DialogTrigger>Open inline dialog</DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Archive project</DialogTitle>
            <DialogDescription>
              Move this project out of the active list. You can restore it later.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose>Keep it</DialogClose>
            <DialogClose>Archive</DialogClose>
          </DialogFooter>
        </DialogContent>
      </DialogPortal>
    </Dialog>
  );
}
